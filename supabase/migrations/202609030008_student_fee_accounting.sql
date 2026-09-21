-- Scholarship rules affect the student's fee, not a sponsor receivable.
-- No existing records are deleted, rebilled or converted into student debt.
-- NOT VALID preserves any legacy sponsor rows but rejects new sponsor charges/receipts.
alter table public.charges add constraint student_fee_charges_only check(payer_type='parent' and sponsor_id is null) not valid;
alter table public.receipts add constraint student_fee_receipts_only check(payer_type='parent' and sponsor_id is null and student_id is not null) not valid;
comment on table public.sponsors is 'Scholarship programme identities for fee eligibility/rules only; not a money ledger.';
comment on table public.community_sponsor_rates is 'Term-specific scholarship rule weights. No sponsor balances or cash tracking.';
comment on constraint student_fee_charges_only on public.charges is 'Legacy sponsor rows are retained unchanged. All new billing is student/parent fees only.';
comment on constraint student_fee_receipts_only on public.receipts is 'Legacy sponsor receipts are retained unchanged and excluded from student fee reports.';

-- Keep the existing private signature for callers. It now returns only tuition
-- and the student's payable contribution, never sponsor monetary allocations.
create or replace function app_private.split_tuition(p_gross numeric,p_parent numeric,p_model text,p_eligible boolean,
 p_jean boolean,p_weights jsonb,p_override numeric default null) returns jsonb
language plpgsql immutable set search_path='' as $$
declare total_weight numeric; parent_due numeric;
begin
 if p_gross is null or p_parent is null or p_model is null or p_eligible is null or p_jean is null
 or p_gross<0 or p_gross<>round(p_gross,2) or p_parent<0 or p_parent<>round(p_parent,2)
 or p_parent>p_gross or p_model not in ('A','B') then raise exception 'Invalid tuition configuration'; end if;
 if p_weights is null or jsonb_typeof(p_weights)<>'object' then raise exception 'Invalid scholarship rules'; end if;
 select coalesce(sum(value::numeric),0) into total_weight from jsonb_each_text(p_weights);
 if total_weight>100 or exists(select 1 from jsonb_each_text(p_weights) where value is null or value::numeric<0) then raise exception 'Invalid scholarship weights'; end if;
 if p_override is not null and (p_override<0 or p_override>p_gross or p_override<>round(p_override,2)) then raise exception 'Invalid parent override'; end if;
 if p_jean and p_override is not null then raise exception 'Jean and parent overrides cannot be combined'; end if;
 if p_eligible and p_jean then parent_due:=0;
 elsif not p_eligible or total_weight=0 then
   if p_override is not null and p_override<p_gross then raise exception 'Reduced contribution requires eligible scholarship support'; end if;
   parent_due:=p_gross;
 else
   parent_due:=coalesce(p_override,case when p_model='A' then p_gross-round(p_gross*total_weight/100,2) else p_parent end);
 end if;
 return jsonb_build_object('parent',parent_due,'gross',p_gross);
end $$;

create or replace function app_private.bill_student(p_student uuid,p_period uuid) returns void
language plpgsql security definer set search_path='' as $$
declare e public.student_enrollments; p public.academic_periods; f public.class_fee_rates;
 weights jsonb; split jsonb; snapshot uuid; eligible boolean;
begin
 select * into e from public.student_enrollments where student_id=p_student and period_id=p_period;
 if not found or e.status<>'active' then return; end if;
 if exists(select 1 from public.billing_snapshots where student_id=p_student and period_id=p_period) then return; end if;
 select * into p from public.academic_periods where id=p_period;
 if p.approved_at is null then raise exception 'Approve the fee schedule before billing'; end if;
 select * into f from public.class_fee_rates where period_id=p_period and class_id=e.class_id;
 if not found then raise exception 'Missing class fee configuration'; end if;
 select sponsorship_eligible and not e.repeating into eligible from public.classes where id=e.class_id;
 select coalesce(jsonb_object_agg(sponsor_id,weight),'{}') into weights from public.community_sponsor_rates where period_id=p_period and community_id=e.community_id;
 split:=app_private.split_tuition(f.tuition,f.parent_contribution,p.model,eligible,e.jean,weights,e.parent_override);
 insert into public.billing_snapshots(student_id,period_id,configuration_version,details)
 values(p_student,p_period,p.config_version,jsonb_build_object('enrollment',to_jsonb(e),'rates',to_jsonb(f),'model',p.model,'weights',weights,'allocation',split,'eligible',eligible,'accounting','student_fees_only')) returning id into snapshot;
 insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','tuition',(split->>'parent')::numeric);
 if not (select registered_before from public.students where id=p_student) and not exists(select 1 from public.charges where student_id=p_student and category='registration') then
   insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','registration',p.registration_amount);
 end if;
 if p.term=3 and f.graduation>0 then insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','graduation',f.graduation); end if;

end $$;

create or replace function public.record_payment(p_request uuid,p_payer text,p_student uuid,p_sponsor text,p_amount numeric,p_date date,p_memo text default '') returns uuid
language plpgsql security definer set search_path='' as $$
declare payload jsonb; existing public.receipts; active uuid; receipt uuid; outstanding numeric; remaining numeric:=p_amount; c record; allocation numeric;
begin
 perform app_private.require_staff(); select active_period_id into active from public.school_state where id for update;
 if p_payer is distinct from 'parent' or p_student is null or p_sponsor is not null then raise exception 'Only student/parent fee payments are recorded'; end if;
 if p_request is null then raise exception 'Payment request key is required'; end if;
 payload:=jsonb_build_object('payer',p_payer,'student',p_student,'sponsor',p_sponsor,'amount',p_amount,'date',p_date,'memo',p_memo);
 select * into existing from public.receipts where request_id=p_request;
 if found then if existing.request_payload<>payload then raise exception 'Request key was used for a different payment'; end if; return existing.id; end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_date is null or p_date>current_date then raise exception 'Invalid payment amount or date'; end if;
 select coalesce(sum(app_private.balance(id)),0) into outstanding from public.charges where payer_type='parent' and student_id=p_student;
 if p_amount>outstanding then raise exception 'Payment exceeds outstanding balance (%)',outstanding; end if;
 insert into public.receipts(request_id,request_payload,payer_type,student_id,sponsor_id,posting_period_id,amount,received_on,memo,created_by)
 values(p_request,payload,p_payer,p_student,p_sponsor,active,p_amount,p_date,p_memo,auth.uid()) returning id into receipt;
 for c in select ch.id,app_private.balance(ch.id) due from public.charges ch join public.academic_periods p on p.id=ch.period_id
 where ch.payer_type='parent' and ch.student_id=p_student
 order by p.period_order,case ch.category when 'registration' then 0 when 'tuition' then 1 when 'graduation' then 2 else -1 end,ch.created_at,ch.id loop
   allocation:=least(remaining,c.due);
   if allocation>0 then insert into public.payment_allocations values(receipt,c.id,allocation); remaining:=remaining-allocation; end if;
   exit when remaining=0;
 end loop;
 if remaining<>0 then raise exception 'Allocation failed to reconcile'; end if;
 perform app_private.audit('payment',receipt::text,null,payload); perform app_private.bump(); return receipt;
end $$;

create or replace function public.reverse_receipt(p_receipt uuid,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare active uuid;
begin
 perform app_private.require_staff(true); select active_period_id into active from public.school_state where id for update;
 if not exists(select 1 from public.receipts where id=p_receipt and payer_type='parent') then raise exception 'Only student fee receipts can be reversed'; end if;
 insert into public.receipt_reversals(receipt_id,posting_period_id,reason,actor_id) values(p_receipt,active,p_reason);
 perform app_private.audit('reverse_receipt',p_receipt::text,null,null,p_reason); perform app_private.bump();
end $$;

create or replace function public.adjust_charge(p_charge uuid,p_delta numeric,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare charge public.charges; snapshot jsonb; split jsonb; target_parent numeric;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 select * into charge from public.charges where id=p_charge;
 if not found or charge.payer_type<>'parent' then raise exception 'Student fee charge not found'; end if;
 if p_delta is null or p_delta=0 or p_delta<>round(p_delta,2) or app_private.balance(p_charge)+p_delta<0 then raise exception 'Invalid adjustment or adjustment would overpay charge; reverse receipt first'; end if;
 if charge.category='tuition' then
   select details into snapshot from public.billing_snapshots where id=charge.snapshot_id;
   if snapshot is null then raise exception 'Missing approved billing snapshot'; end if;
   select charge.amount+coalesce(sum(delta),0)+p_delta into target_parent from public.charge_adjustments where charge_id=p_charge;
   split:=app_private.split_tuition((snapshot->'allocation'->>'gross')::numeric,(snapshot->'rates'->>'parent_contribution')::numeric,snapshot->>'model',
     coalesce((snapshot->>'eligible')::boolean,(select sponsorship_eligible from public.classes where id=snapshot->'enrollment'->>'class_id') and not (snapshot->'enrollment'->>'repeating')::boolean),
     (snapshot->'enrollment'->>'jean')::boolean,snapshot->'weights',target_parent);
 end if;
 insert into public.charge_adjustments(charge_id,delta,reason,actor_id) values(p_charge,p_delta,p_reason,auth.uid());
 perform app_private.audit('adjust_charge',p_charge::text,null,jsonb_build_object('delta',p_delta,'reconciled_tuition',split),p_reason); perform app_private.bump();
end $$;

create or replace function public.preview_declaration(p_target uuid,p_exceptions jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare target public.academic_periods; e public.student_enrollments; f public.class_fee_rates; weights jsonb; split jsonb;
 parent_total numeric:=0; enrollment_count integer:=0; graduated integer:=0; left_count integer:=0;
 reg numeric; token text; parent_debt numeric;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for share;
 if exists(select 1 from public.academic_periods p join public.school_state s on s.active_period_id=p.id where p.approved_at is null) then raise exception 'Approve and bill the current term before declaring another'; end if;
 if exists(select 1 from public.student_enrollments en join public.school_state s on s.active_period_id=en.period_id where en.status='active' and not exists(select 1 from public.billing_snapshots b where b.student_id=en.student_id and b.period_id=en.period_id)) then raise exception 'Current-term billing is incomplete'; end if;
 select * into target from public.academic_periods where id=p_target;
 if target.approved_at is null then raise exception 'Review and approve next-period fees before previewing declaration'; end if;
 for e in select * from app_private.project_enrollments(p_target,p_exceptions) loop
   if e.status='graduated' then graduated:=graduated+1; continue; end if;
   if e.status='left' then left_count:=left_count+1; continue; end if;
   enrollment_count:=enrollment_count+1;
   if e.age>100 then raise exception 'School age exceeds the supported range'; end if;
   select * into f from public.class_fee_rates where period_id=p_target and class_id=e.class_id;
   if not found then raise exception 'Missing class rate'; end if;
   select coalesce(jsonb_object_agg(sponsor_id,weight),'{}') into weights from public.community_sponsor_rates where period_id=p_target and community_id=e.community_id;
   split:=app_private.split_tuition(f.tuition,f.parent_contribution,target.model,(select sponsorship_eligible from public.classes where id=e.class_id) and not e.repeating,e.jean,weights,e.parent_override);
   reg:=case when (select registered_before from public.students where id=e.student_id) or exists(select 1 from public.charges where student_id=e.student_id and category='registration') then 0 else target.registration_amount end;
   parent_total:=parent_total+(split->>'parent')::numeric+reg+f.graduation;
 end loop;
 select coalesce(sum(app_private.balance(id)),0) into parent_debt from public.charges where payer_type='parent';
 select md5(revision::text||p_target::text||target.config_version::text||p_exceptions::text) into token from public.school_state;
 return jsonb_build_object('token',token,'target',to_jsonb(target),'enrolled',enrollment_count,'graduated',graduated,'left',left_count,'parent_charges',parent_total,'parent_outstanding',parent_debt);
end $$;

create or replace function public.billing_preview(p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.academic_periods; e public.student_enrollments; f public.class_fee_rates; weights jsonb; split jsonb;
 parent_total numeric:=0; count_students integer:=0; unbilled integer:=0; reg numeric;
begin
 perform app_private.require_staff(true);
 select * into p from public.academic_periods where id=p_period;
 if not found then raise exception 'Period not found'; end if;
 for e in select * from public.student_enrollments where period_id=p_period and status='active' loop
   count_students:=count_students+1;
   if exists(select 1 from public.billing_snapshots where student_id=e.student_id and period_id=p_period) then continue; end if;
   unbilled:=unbilled+1;
   select * into f from public.class_fee_rates where period_id=p_period and class_id=e.class_id;
   if not found then raise exception 'Missing class fee'; end if;
   select coalesce(jsonb_object_agg(sponsor_id,weight),'{}') into weights from public.community_sponsor_rates where period_id=p_period and community_id=e.community_id;
   split:=app_private.split_tuition(f.tuition,f.parent_contribution,p.model,(select sponsorship_eligible from public.classes where id=e.class_id) and not e.repeating,e.jean,weights,e.parent_override);
   reg:=case when (select registered_before from public.students where id=e.student_id) or exists(select 1 from public.charges where student_id=e.student_id and category='registration') then 0 else p.registration_amount end;
   parent_total:=parent_total+(split->>'parent')::numeric+reg+f.graduation;
 end loop;
 return jsonb_build_object('enrolled',count_students,'unbilled',unbilled,'parent_charges',parent_total,'configuration_version',p.config_version);
end $$;

-- Deprecated private output sponsorDue is a compatibility zero, never read or exposed by the staff APIs.

create or replace function app_private.register_rows(p_period uuid) returns table(
 id uuid,"admissionNumber" text,name text,gender text,age integer,"classId" text,"className" text,community text,status text,"left" boolean,
 comment text,guardian text,"guardianPhones" text[],"registrationPaid" numeric,"feePaid" numeric,"registrationDue" numeric,"oldDebt" numeric,"parentDue" numeric,"sponsorDue" numeric)
language sql stable security definer set search_path='' as $$
 with chosen as (select period_order from public.academic_periods where id=p_period), enrolled as (
 select distinct on (e.student_id) e.* from public.student_enrollments e join public.academic_periods p on p.id=e.period_id,chosen
 where p.period_order<=chosen.period_order order by e.student_id,p.period_order desc
 ), money as (
 select c.student_id,
 coalesce(sum(c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0)-app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and c.category='registration'),0) reg_paid,
 coalesce(sum(c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0)-app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and c.category in ('tuition','graduation') and c.period_id=p_period),0) fee_paid,
 coalesce(sum(app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and c.category='registration'),0) reg_due,
 coalesce(sum(app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and p.period_order<chosen.period_order),0) old_debt,
 coalesce(sum(app_private.balance(c.id,chosen.period_order)),0) parent_due
 from public.charges c join public.academic_periods p on p.id=c.period_id,chosen where c.payer_type='parent' and p.period_order<=chosen.period_order group by c.student_id
 ) select s.id,s.admission_number,s.name,s.gender,e.age,e.class_id,c.name,m.name,e.status,e.status='left',s.comment,g.name,coalesce(g.phone_numbers,'{}'),
 coalesce(f.reg_paid,0),coalesce(f.fee_paid,0),coalesce(f.reg_due,0),coalesce(f.old_debt,0),coalesce(f.parent_due,0),0::numeric
 from enrolled e join public.students s on s.id=e.student_id join public.classes c on c.id=e.class_id join public.communities m on m.id=e.community_id
 left join public.guardians g on g.id=s.guardian_id left join money f on f.student_id=s.id
$$;

create or replace function public.student_register(p_period uuid,p_offset integer default 0,p_limit integer default 100,p_search text default '',p_class text default '',p_gender text default '',p_balance text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.require_staff();
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Choose an opened academic period'; end if;
 if p_offset<0 or p_limit<1 or p_limit>500 then raise exception 'Invalid page'; end if;
 with filtered as (
 select r.* from app_private.register_rows(p_period) r where (p_search='' or concat_ws(' ',r.name,r."admissionNumber",r.community,r.comment) ilike '%'||p_search||'%')
 and (p_class='' or r."classId"=p_class) and (p_gender='' or r.gender=p_gender)
 and (p_balance='' or (p_balance='owing' and r."parentDue">0) or (p_balance='cleared' and r."parentDue"=0))
 ), page as (select f.* from filtered f join public.classes c on c.id=f."classId" order by c.sort_order,f.name,f.id offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from filtered),'records',coalesce(jsonb_agg(to_jsonb(page)-'sponsorDue'),'[]')) into result from page;
 return result;
end $$;

create or replace function public.student_detail(p_student uuid,p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform app_private.require_staff();
 return (select to_jsonb(r)-'sponsorDue' from app_private.register_rows(p_period) r where id=p_student);
end $$;

create or replace function public.student_history(p_student uuid,p_kind text,p_offset integer default 0,p_limit integer default 100) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare rows jsonb; total bigint; summaries jsonb:='[]';
begin
 perform app_private.require_staff();
 if p_offset<0 or p_limit<1 or p_limit>500 then raise exception 'Invalid page'; end if;
 if p_kind='results' then
   select coalesce(jsonb_agg(x order by x.session desc,x.term desc),'[]') into summaries from (
     select p.session,p.term,count(*) subjects,round(avg(r.total),2) average from public.results r join public.academic_periods p on p.id=r.period_id where r.student_id=p_student group by p.session,p.term
   ) x;
   select count(*) into total from public.results where student_id=p_student;
   select coalesce(jsonb_agg(x),'[]') into rows from (select r.id,r.ca_score as "caScore",r.exam_score as "examScore",r.total,r.published,s.name subject,p.session,'Term '||p.term term,c.name "className"
   from public.results r join public.subjects s on s.id=r.subject_id join public.academic_periods p on p.id=r.period_id join public.student_enrollments e on e.student_id=r.student_id and e.period_id=r.period_id join public.classes c on c.id=e.class_id
   where r.student_id=p_student order by p.period_order desc,s.name,r.id offset p_offset limit p_limit) x;
 elsif p_kind='payments' then
   select count(*) into total from public.payment_allocations a join public.charges c on c.id=a.charge_id where c.student_id=p_student and c.payer_type='parent';
   select coalesce(jsonb_agg(x),'[]') into rows from (select r.id::text||'/'||c.id::text id,r.id "receiptId",a.amount,c.category,r.payer_type "payerType",r.sponsor_id "sponsorId",r.received_on date,p.session,'Term '||p.term term,
   sp.session||' / Term '||sp.term "sourcePeriod",case when v.receipt_id is null then 'completed' else 'reversed' end status,r.memo
   from public.payment_allocations a join public.charges c on c.id=a.charge_id join public.receipts r on r.id=a.receipt_id join public.academic_periods p on p.id=r.posting_period_id join public.academic_periods sp on sp.id=c.period_id left join public.receipt_reversals v on v.receipt_id=r.id
   where c.student_id=p_student and c.payer_type='parent' and r.payer_type='parent' order by r.created_at desc,r.id,c.id offset p_offset limit p_limit) x;
 elsif p_kind='charges' then
   select count(*) into total from public.charges where student_id=p_student and payer_type='parent';
   select coalesce(jsonb_agg(x),'[]') into rows from (select c.*,app_private.balance(c.id) outstanding,p.session,'Term '||p.term term,
   coalesce((select jsonb_agg(a order by a.created_at) from public.charge_adjustments a where a.charge_id=c.id),'[]') adjustments
   from public.charges c join public.academic_periods p on p.id=c.period_id where c.student_id=p_student and c.payer_type='parent' order by p.period_order desc,c.id offset p_offset limit p_limit) x;
 elsif p_kind='enrollments' then
   select count(*) into total from public.student_enrollments where student_id=p_student;
   select coalesce(jsonb_agg(x),'[]') into rows from (select e.*,p.session,p.term,c.name "className",m.name community,(b.details #- '{allocation,sponsors}') billing
   from public.student_enrollments e join public.academic_periods p on p.id=e.period_id join public.classes c on c.id=e.class_id join public.communities m on m.id=e.community_id left join public.billing_snapshots b on b.student_id=e.student_id and b.period_id=e.period_id
   where e.student_id=p_student order by p.period_order desc offset p_offset limit p_limit) x;
 else raise exception 'Unknown history kind'; end if;
 return jsonb_build_object('records',rows,'total',total,'summaries',summaries);
end $$;

create or replace function public.dashboard_summary(p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; collections numeric;
begin
 perform app_private.require_staff();
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Choose an opened academic period'; end if;
 select coalesce(sum(amount),0) into collections from public.receipts where posting_period_id=p_period and payer_type='parent';
 select collections-coalesce(sum(r.amount),0) into collections from public.receipt_reversals v join public.receipts r on r.id=v.receipt_id where v.posting_period_id=p_period and r.payer_type='parent';
 select jsonb_build_object('active_students',count(*) filter(where status='active'),'left_students',count(*) filter(where status='left'),
 'owing_students',count(*) filter(where "parentDue">0),'parent_outstanding',coalesce(sum("parentDue"),0),'old_debt',coalesce(sum("oldDebt"),0),
 'parent_collections',collections,'teachers',(select count(*) from public.teachers where is_active and is_teaching_staff),
 'parent_charges',(select coalesce(sum(c.amount+coalesce((select sum(delta) from public.charge_adjustments where charge_id=c.id),0)),0) from public.charges c where period_id=p_period and payer_type='parent'))
 into result from app_private.register_rows(p_period);
 return result;
end $$;

-- Invalidate previews produced under the previous accounting mode.
select app_private.bump();

