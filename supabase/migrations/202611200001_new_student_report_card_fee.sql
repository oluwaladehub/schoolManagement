-- Report cards are a separate one-time fee, explicitly marked on the student form.
-- No historical rebilling. Existing students are unmarked by default.
alter table public.students add column report_card_due_marked boolean not null default false;
alter table public.academic_periods add column report_card_amount numeric(14,2) not null default 0
 check(report_card_amount>=0);
alter table public.charges drop constraint charges_category_check;
alter table public.charges add constraint charges_category_check
 check(category in ('registration','tuition','graduation','opening_debt','report_card'));
create unique index lifetime_report_card on public.charges(student_id) where category='report_card';

create function app_private.report_card_due(p_student uuid,p_period uuid) returns numeric
language sql stable security definer set search_path='' as $$
 select case when s.report_card_due_marked
   and not exists(select 1 from public.charges c where c.student_id=s.id and c.category='report_card')
 then p.report_card_amount else 0 end
 from public.students s cross join public.academic_periods p where s.id=p_student and p.id=p_period
$$;
revoke all on function app_private.report_card_due(uuid,uuid) from public,anon,authenticated;

-- Preserve six-argument callers; an omitted amount keeps the saved report card fee.
drop function public.save_fee_configuration(uuid,bigint,text,numeric,jsonb,jsonb);

create or replace function public.save_fee_configuration(p_period uuid,p_version bigint,p_model text,p_registration numeric,p_rates jsonb,p_weights jsonb,p_report_card numeric default null) returns void
language plpgsql security definer set search_path='' as $$
declare p public.academic_periods; item jsonb;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 select * into p from public.academic_periods where id=p_period for update;
 if not found or p.approved_at is not null or p.status='closed' then raise exception 'Only unapproved schedules may be edited'; end if;
 if p.config_version<>p_version then raise exception 'Schedule changed; refresh and review'; end if;
 if p_report_card is not null and (p_report_card<0 or p_report_card<>round(p_report_card,2)) then raise exception 'Use a non-negative report card fee in exact kobo'; end if;
 if p_registration<>round(p_registration,2) then raise exception 'Use exact kobo amounts'; end if;
 delete from public.class_fee_rates where period_id=p_period;
 for item in select value from jsonb_array_elements(p_rates) loop
   if (item->>'tuition')::numeric<>round((item->>'tuition')::numeric,2) or (item->>'parent_contribution')::numeric<>round((item->>'parent_contribution')::numeric,2) or (item->>'graduation')::numeric<>round((item->>'graduation')::numeric,2) then raise exception 'Use exact kobo amounts'; end if;
   if p.term<>3 and (item->>'graduation')::numeric<>0 then raise exception 'Graduation fees apply only in Term 3'; end if;
   insert into public.class_fee_rates values(p_period,item->>'class_id',(item->>'tuition')::numeric,(item->>'parent_contribution')::numeric,(item->>'graduation')::numeric);
 end loop;
 if (select count(*) from public.class_fee_rates where period_id=p_period)<>(select count(*) from public.classes) then raise exception 'Every class needs a rate'; end if;
 delete from public.community_sponsor_rates where period_id=p_period;
 for item in select value from jsonb_array_elements(p_weights) loop
   insert into public.community_sponsor_rates values(p_period,item->>'community_id',item->>'sponsor_id',(item->>'weight')::numeric);
 end loop;
 if exists(select 1 from public.community_sponsor_rates where period_id=p_period group by community_id having sum(weight)>100) then raise exception 'Community weights exceed 100'; end if;
 update public.academic_periods set model=p_model,registration_amount=p_registration,report_card_amount=coalesce(p_report_card,p.report_card_amount),config_version=config_version+1 where id=p_period;
 perform app_private.audit('fee_configuration',p_period::text,to_jsonb(p),jsonb_build_object('rates',p_rates,'weights',p_weights,'model',p_model,'registration',p_registration,'report_card',coalesce(p_report_card,p.report_card_amount)));
 perform app_private.bump();
end $$;

revoke all on function public.save_fee_configuration(uuid,bigint,text,numeric,jsonb,jsonb,numeric) from public,anon;
grant execute on function public.save_fee_configuration(uuid,bigint,text,numeric,jsonb,jsonb,numeric) to authenticated;

create or replace function app_private.bill_student(p_student uuid,p_period uuid) returns void
language plpgsql security definer set search_path='' as $$
declare e public.student_enrollments; p public.academic_periods; f public.class_fee_rates;
 weights jsonb; split jsonb; snapshot uuid; eligible boolean; card numeric;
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
 card:=app_private.report_card_due(p_student,p_period);
 split:=app_private.split_tuition(f.tuition,f.parent_contribution,p.model,eligible,e.jean,weights,e.parent_override);
 insert into public.billing_snapshots(student_id,period_id,configuration_version,details)
 values(p_student,p_period,p.config_version,jsonb_build_object('enrollment',to_jsonb(e),'rates',to_jsonb(f),'model',p.model,'weights',weights,'allocation',split,'eligible',eligible,'accounting','student_fees_only','report_card_amount',p.report_card_amount)) returning id into snapshot;
 insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','tuition',(split->>'parent')::numeric);
 if not (select registered_before from public.students where id=p_student) and not exists(select 1 from public.charges where student_id=p_student and category='registration') then
   insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','registration',p.registration_amount);
 end if;
 if card>0 then insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','report_card',card); end if;
 if p.term=3 and f.graduation>0 then insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','graduation',f.graduation); end if;

end $$;

create or replace function public.save_student(p_id uuid,p_record jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare active uuid; result uuid; before_row public.students; e public.student_enrollments; billed boolean;
begin
 perform app_private.require_staff(); select active_period_id into active from public.school_state where id for update;
 if exists(select 1 from jsonb_object_keys(p_record) k where k not in ('admission_number','name','gender','age','class_id','community_id','guardian_id','status','comment','registration_due','report_card_due','registered_before','repeating','jean','parent_override','override_reason')) then raise exception 'Unknown or protected field'; end if;
 if app_private.role()<>'admin' and p_record ?| array['parent_override','override_reason'] then raise exception 'Only admin may change individual fee overrides' using errcode='42501'; end if;
 select * into before_row from public.students where id=p_id;
 if p_id is not null and not found then raise exception 'Student not found'; end if;
 select * into e from public.student_enrollments where student_id=p_id and period_id=active;
 if p_id is not null and (p_record ? 'admission_number' and p_record->>'admission_number'<>before_row.admission_number) then raise exception 'Admission identifier is permanent'; end if;
 billed:=exists(select 1 from public.billing_snapshots where student_id=p_id and period_id=active);
 if p_record ? 'parent_override' and (p_record->>'parent_override')::numeric<>round((p_record->>'parent_override')::numeric,2) then raise exception 'Use exact kobo amounts for overrides'; end if;
 if billed and p_record ?| array['parent_override','override_reason'] then raise exception 'Billed fee overrides are frozen; use audited charge corrections'; end if;
 insert into public.students(id,admission_number,name,gender,age,class_id,community_id,guardian_id,status,registered_before,registration_due_marked,comment)
 values(coalesce(p_id,gen_random_uuid()),coalesce(p_record->>'admission_number',before_row.admission_number),coalesce(p_record->>'name',before_row.name),coalesce(p_record->>'gender',before_row.gender),
 coalesce((p_record->>'age')::int,before_row.age),coalesce(p_record->>'class_id',before_row.class_id),coalesce(p_record->>'community_id',before_row.community_id),
 case when p_record ? 'guardian_id' then (p_record->>'guardian_id')::uuid else before_row.guardian_id end,coalesce(p_record->>'status',before_row.status,'active'),
 case when p_record ? 'registration_due' then not (p_record->>'registration_due')::boolean else coalesce((p_record->>'registered_before')::boolean,before_row.registered_before,true) end,
 case when p_record ? 'registration_due' then (p_record->>'registration_due')::boolean else coalesce(before_row.registration_due_marked,false) end,coalesce(p_record->>'comment',before_row.comment,''))
 on conflict(id) do update set name=excluded.name,gender=excluded.gender,age=excluded.age,class_id=excluded.class_id,community_id=excluded.community_id,guardian_id=excluded.guardian_id,status=excluded.status,registered_before=excluded.registered_before,registration_due_marked=excluded.registration_due_marked,comment=excluded.comment,updated_at=now() returning id into result;
 if p_record ? 'report_card_due' then update public.students set report_card_due_marked=(p_record->>'report_card_due')::boolean where id=result; end if;
 insert into public.student_enrollments(student_id,period_id,class_id,community_id,age,status,repeating,jean,parent_override,override_reason)
 select result,active,s.class_id,s.community_id,s.age,s.status,coalesce((p_record->>'repeating')::boolean,e.repeating,false),coalesce((p_record->>'jean')::boolean,e.jean,false),
 case when p_record ? 'parent_override' then (p_record->>'parent_override')::numeric else e.parent_override end,coalesce(p_record->>'override_reason',e.override_reason)
 from public.students s where id=result
 on conflict(student_id,period_id) do update set class_id=excluded.class_id,community_id=excluded.community_id,age=excluded.age,status=excluded.status,repeating=excluded.repeating,jean=excluded.jean,parent_override=excluded.parent_override,override_reason=excluded.override_reason;
 if not billed then
   perform app_private.split_tuition(f.tuition,f.parent_contribution,p.model,c.sponsorship_eligible and not en.repeating,en.jean,
     coalesce((select jsonb_object_agg(sponsor_id,weight) from public.community_sponsor_rates where period_id=active and community_id=en.community_id),'{}'),en.parent_override)
   from public.student_enrollments en join public.classes c on c.id=en.class_id join public.class_fee_rates f on f.class_id=en.class_id and f.period_id=en.period_id join public.academic_periods p on p.id=en.period_id
   where en.student_id=result and en.period_id=active and en.status='active';
 end if;
 if p_record ? 'registration_due' and not (p_record->>'registration_due')::boolean then
   delete from public.charges c where c.student_id=result and c.category='registration'
   and not exists(select 1 from public.payment_allocations a where a.charge_id=c.id)
   and not exists(select 1 from public.charge_adjustments a where a.charge_id=c.id);
 elsif p_record ? 'registration_due' and (p_record->>'registration_due')::boolean and billed
   and not exists(select 1 from public.charges where student_id=result and category='registration') then
   insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount)
   select result,active,b.id,'parent','registration',p.registration_amount from public.billing_snapshots b join public.academic_periods p on p.id=b.period_id where b.student_id=result and b.period_id=active;
 end if;
 if (select approved_at is not null from public.academic_periods where id=active) then perform app_private.bill_student(result,active); end if;
 if p_record ? 'report_card_due' and not (p_record->>'report_card_due')::boolean then
   if exists(select 1 from public.charges c where c.student_id=result and c.category='report_card' and
      (exists(select 1 from public.payment_allocations a where a.charge_id=c.id) or exists(select 1 from public.charge_adjustments a where a.charge_id=c.id))) then
     raise exception 'A paid or adjusted report card fee cannot be unchecked. Use an audited correction.';
   end if;
   delete from public.charges where student_id=result and category='report_card';
 elsif p_record ? 'report_card_due' and (p_record->>'report_card_due')::boolean and billed then
   insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount)
   select result,active,b.id,'parent','report_card',app_private.report_card_due(result,active)
   from public.billing_snapshots b where b.student_id=result and b.period_id=active and app_private.report_card_due(result,active)>0;
 end if;
 perform app_private.audit('save_student',result::text,to_jsonb(before_row),p_record,p_record->>'override_reason'); perform app_private.bump(); return result;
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
   parent_total:=parent_total+(split->>'parent')::numeric+reg+case when p.term=3 then f.graduation else 0 end+coalesce(app_private.report_card_due(e.student_id,p.id),0);
 end loop;
 return jsonb_build_object('enrolled',count_students,'unbilled',unbilled,'parent_charges',parent_total,'configuration_version',p.config_version);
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
   parent_total:=parent_total+(split->>'parent')::numeric+reg+case when target.term=3 then f.graduation else 0 end+coalesce(app_private.report_card_due(e.student_id,target.id),0);
 end loop;
 select coalesce(sum(app_private.balance(id)),0) into parent_debt from public.charges where payer_type='parent';
 select md5(revision::text||p_target::text||target.config_version::text||p_exceptions::text) into token from public.school_state;
 return jsonb_build_object('token',token,'target',to_jsonb(target),'enrolled',enrollment_count,'graduated',graduated,'left',left_count,'parent_charges',parent_total,'parent_outstanding',parent_debt);
end $$;

create or replace function public.prepare_next_period() returns uuid language plpgsql security definer set search_path='' as $$
declare source public.academic_periods; target uuid; next_session text; next_term integer;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 select p.* into source from public.academic_periods p join public.school_state s on s.active_period_id=p.id;
 next_term:=case when source.term=3 then 1 else source.term+1 end;
 next_session:=case when source.term=3 then (left(source.session,4)::int+1)::text||'/'||(right(source.session,4)::int+1)::text else source.session end;
 select id into target from public.academic_periods where session=next_session and term=next_term;
 if found then return target; end if;
 insert into public.academic_periods(session,term,model,registration_amount,report_card_amount) values(next_session,next_term,source.model,source.registration_amount,source.report_card_amount) returning id into target;
 -- Templates are draft references, never automatically approved.
 insert into public.class_fee_rates select target,class_id,tuition,parent_contribution,graduation from public.reference_fee_templates where term=next_term;
 insert into public.community_sponsor_rates select target,community_id,sponsor_id,weight from public.community_sponsor_rates where period_id=source.id;
 perform app_private.audit('prepare_period',target::text); perform app_private.bump(); return target;
end $$;

create or replace function public.student_fee_preview(p_class text,p_community text,p_repeating boolean default false,p_jean boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare active uuid; p public.academic_periods; f public.class_fee_rates; weights jsonb; split jsonb; eligible boolean;
begin
 perform app_private.require_staff();
 select active_period_id into active from public.school_state where id;
 select * into p from public.academic_periods where id=active;
 select * into f from public.class_fee_rates where period_id=active and class_id=p_class;
 if not found then raise exception 'Missing class fee configuration'; end if;
 if not exists(select 1 from public.communities where id=p_community) then raise exception 'Community not found'; end if;
 select sponsorship_eligible and not coalesce(p_repeating,false) into eligible from public.classes where id=p_class;
 select coalesce(jsonb_object_agg(sponsor_id,weight),'{}') into weights from public.community_sponsor_rates where period_id=active and community_id=p_community;
 split:=app_private.split_tuition(f.tuition,f.parent_contribution,p.model,eligible,coalesce(p_jean,false),weights,null);
 return jsonb_build_object(
  'period',active,'model',p.model,'tuition',f.tuition,'parentTuition',(split->>'parent')::numeric,
  'scholarship',f.tuition-(split->>'parent')::numeric,'registration',p.registration_amount,'reportCard',p.report_card_amount,
  'eligible',eligible,'weights',weights
 );
end $$;

drop function public.record_payment(uuid,text,uuid,text,numeric,date,text);

create or replace function public.record_payment(p_request uuid,p_payer text,p_student uuid,p_sponsor text,p_amount numeric,p_date date,p_memo text default '',p_category text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare payload jsonb; existing public.receipts; active uuid; receipt uuid; outstanding numeric; remaining numeric:=p_amount; c record; allocation numeric;
begin
 perform app_private.require_staff(); select active_period_id into active from public.school_state where id for update;
 if p_payer is distinct from 'parent' or p_student is null or p_sponsor is not null then raise exception 'Only student/parent fee payments are recorded'; end if;
 if p_category is not null and p_category not in ('registration','report_card','tuition','graduation','opening_debt') then raise exception 'Invalid payment category'; end if;
 if p_request is null then raise exception 'Payment request key is required'; end if;
 payload:=jsonb_build_object('payer',p_payer,'student',p_student,'sponsor',p_sponsor,'amount',p_amount,'date',p_date,'memo',p_memo);
 if p_category is not null then payload:=payload||jsonb_build_object('category',p_category); end if;
 select * into existing from public.receipts where request_id=p_request;
 if found then if existing.request_payload<>payload then raise exception 'Request key was used for a different payment'; end if; return existing.id; end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_date is null or p_date>current_date then raise exception 'Invalid payment amount or date'; end if;
 select coalesce(sum(app_private.balance(id)),0) into outstanding from public.charges where payer_type='parent' and student_id=p_student and (p_category is null or category=p_category);
 if p_amount>outstanding then raise exception 'Payment exceeds outstanding balance (%)',outstanding; end if;
 insert into public.receipts(request_id,request_payload,payer_type,student_id,sponsor_id,posting_period_id,amount,received_on,memo,created_by)
 values(p_request,payload,p_payer,p_student,p_sponsor,active,p_amount,p_date,p_memo,auth.uid()) returning id into receipt;
 for c in select ch.id,app_private.balance(ch.id) due from public.charges ch join public.academic_periods p on p.id=ch.period_id
 where ch.payer_type='parent' and ch.student_id=p_student and (p_category is null or ch.category=p_category)
 order by p.period_order,case ch.category when 'registration' then 0 when 'tuition' then 1 when 'report_card' then 2 when 'graduation' then 3 else -1 end,ch.created_at,ch.id loop
   allocation:=least(remaining,c.due);
   if allocation>0 then insert into public.payment_allocations values(receipt,c.id,allocation); remaining:=remaining-allocation; end if;
   exit when remaining=0;
 end loop;
 if remaining<>0 then raise exception 'Allocation failed to reconcile'; end if;
 perform app_private.audit('payment',receipt::text,null,payload); perform app_private.bump(); return receipt;
end $$;
revoke all on function public.record_payment(uuid,text,uuid,text,numeric,date,text,text) from public,anon;
grant execute on function public.record_payment(uuid,text,uuid,text,numeric,date,text,text) to authenticated;


create or replace function app_private.register_rows(p_period uuid) returns table(
 id uuid,"admissionNumber" text,name text,gender text,age integer,"classId" text,"className" text,community text,status text,"left" boolean,
 comment text,guardian text,"guardianPhones" text[],"registrationPaid" numeric,"feePaid" numeric,"registrationDue" numeric,"oldDebt" numeric,"parentDue" numeric,"sponsorDue" numeric)
language sql stable security definer set search_path='' as $$
 with chosen as (select period_order from public.academic_periods where id=p_period), enrolled as (
 select e.* from public.student_enrollments e where e.period_id=p_period
 ), money as (
 select c.student_id,
 coalesce(sum(c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0)-app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and c.category='registration'),0) reg_paid,
 coalesce(sum(c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0)-app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and c.category in ('tuition','graduation','report_card') and c.period_id=p_period),0) fee_paid,
 coalesce(sum(app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and c.category='registration'),0) reg_due,
 coalesce(sum(app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and (p.period_order<chosen.period_order or c.category='opening_debt')),0) old_debt,
 coalesce(sum(app_private.balance(c.id,chosen.period_order)),0) parent_due
 from public.charges c join public.academic_periods p on p.id=c.period_id,chosen where c.payer_type='parent' and p.period_order<=chosen.period_order group by c.student_id
 ) select s.id,s.admission_number,s.name,s.gender,e.age,e.class_id,c.name,m.name,e.status,e.status='left',s.comment,g.name,coalesce(g.phone_numbers,'{}'),
 coalesce(f.reg_paid,0),coalesce(f.fee_paid,0),coalesce(f.reg_due,0),coalesce(f.old_debt,0),coalesce(f.parent_due,0),0::numeric
 from enrolled e join public.students s on s.id=e.student_id join public.classes c on c.id=e.class_id join public.communities m on m.id=e.community_id
 left join public.guardians g on g.id=s.guardian_id left join money f on f.student_id=s.id
$$;

create or replace function public.student_portal() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare student_row public.students; chosen public.academic_periods; enrollment public.student_enrollments; guardian_row public.guardians; result jsonb;
begin
 if app_private.role()<>'student' then raise exception 'This workspace requires an active student account' using errcode='42501'; end if;
 if not exists(select 1 from public.profiles where id=auth.uid() and role='student' and is_active) then raise exception 'This student account is inactive' using errcode='42501'; end if;
 select * into student_row from public.students where profile_id=auth.uid();
 if not found then raise exception 'No student record is linked to this login' using errcode='42501'; end if;
 select p.* into chosen from public.academic_periods p join public.school_state s on s.active_period_id=p.id;
 select * into enrollment from public.student_enrollments where student_id=student_row.id and period_id=chosen.id;
 if student_row.guardian_id is not null then select * into guardian_row from public.guardians where id=student_row.guardian_id; end if;
 with current_charges as (
   select c.id,c.category,c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0) expected,app_private.balance(c.id,chosen.period_order) outstanding
   from public.charges c where c.student_id=student_row.id and c.payer_type='parent' and c.period_id=chosen.id and c.category<>'opening_debt'
 ), fee_summary as (
   select coalesce(sum(expected),0) expected,coalesce(sum(expected-outstanding),0) paid,coalesce(sum(outstanding),0) outstanding,
     coalesce(sum(expected) filter(where category='tuition'),0) tuition,coalesce(sum(expected) filter(where category='registration'),0) registration,coalesce(sum(expected) filter(where category='report_card'),0) "reportCard",coalesce(sum(expected) filter(where category='graduation'),0) graduation from current_charges
 ), previous_debt as (
   select coalesce(sum(app_private.balance(c.id,chosen.period_order)),0) amount from public.charges c join public.academic_periods p on p.id=c.period_id
   where c.student_id=student_row.id and c.payer_type='parent' and (p.period_order<chosen.period_order or c.category='opening_debt')
 ), scores as (
   select r.id,r.subject_id,s.name subject,r.ca_score,r.exam_score,r.total,r.updated_at from public.results r join public.subjects s on s.id=r.subject_id
   where r.student_id=student_row.id and r.period_id=chosen.id and r.published
 ), payment_rows as (
   select r.id,r.received_on date,r.memo,coalesce(sum(a.amount),0) amount,string_agg(distinct c.category,', ' order by c.category) category,bool_or(v.receipt_id is not null) reversed
   from public.receipts r join public.payment_allocations a on a.receipt_id=r.id join public.charges c on c.id=a.charge_id left join public.receipt_reversals v on v.receipt_id=r.id
   where r.student_id=student_row.id and r.posting_period_id=chosen.id group by r.id,r.received_on,r.memo order by r.received_on desc,r.id desc
 ), class_subjects as (
   select s.id,s.name from public.subjects s where enrollment.class_id is not null and s.class_id=enrollment.class_id and app_private.subject_in_period(s.id,chosen.id)
 )
 select jsonb_build_object(
   'school',coalesce((select to_jsonb(settings) from public.school_settings settings where id),jsonb_build_object('school_name','Wesley Nursery & Primary School')),
   'period',to_jsonb(chosen),
   'student',jsonb_build_object('id',student_row.id,'admissionNumber',student_row.admission_number,'name',student_row.name,'gender',student_row.gender,'age',coalesce(enrollment.age,student_row.age),'status',coalesce(enrollment.status,student_row.status),'classId',coalesce(enrollment.class_id,student_row.class_id),'className',coalesce((select name from public.classes where id=coalesce(enrollment.class_id,student_row.class_id)),'Not assigned'),'community',coalesce((select name from public.communities where id=coalesce(enrollment.community_id,student_row.community_id)),'Not recorded'),'comment',student_row.comment,'photoPath',student_row.photo_path),
   'guardian',case when guardian_row.id is null then null else jsonb_build_object('name',guardian_row.name,'phones',guardian_row.phone_numbers,'email',guardian_row.email) end,
   'fees',(select to_jsonb(f)||jsonb_build_object('previousDebt',(select amount from previous_debt)) from fee_summary f),
   'subjects',coalesce((select jsonb_agg(cs order by cs.name) from class_subjects cs),'[]'::jsonb),
   'results',coalesce((select jsonb_agg(sc order by sc.subject) from scores sc),'[]'::jsonb),
   'payments',coalesce((select jsonb_agg(pr order by pr.date desc,pr.id desc) from payment_rows pr),'[]'::jsonb)
 ) into result;
 return result;
end $$;

select app_private.bump();

create or replace function public.student_register(p_period uuid,p_offset integer default 0,p_limit integer default 100,p_search text default '',p_class text default '',p_gender text default '',p_balance text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.require_staff();
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Choose an opened academic period'; end if;
 if p_offset<0 or p_limit<1 or p_limit>500 then raise exception 'Invalid page'; end if;
 with filtered as (
 select r.*,s.registration_due_marked as "registrationRequired",s.report_card_due_marked as "reportCardRequired",coalesce((select sum(app_private.balance(ch.id,(select period_order from public.academic_periods where id=p_period))) from public.charges ch join public.academic_periods cp on cp.id=ch.period_id where ch.student_id=s.id and ch.category='report_card' and cp.period_order<=(select period_order from public.academic_periods where id=p_period)),0) as "reportCardDue",e.repeating,e.jean
 from app_private.register_rows(p_period) r join public.students s on s.id=r.id join public.student_enrollments e on e.student_id=r.id and e.period_id=p_period
 where (p_search='' or concat_ws(' ',r.name,r."admissionNumber",r.community,r.comment) ilike '%'||p_search||'%')
 and (p_class='' or r."classId"=p_class) and (p_gender='' or r.gender=p_gender)
 and (p_balance='' or (p_balance='owing' and r."parentDue">0) or (p_balance='cleared' and r."parentDue"=0))
 ), page as (select f.* from filtered f join public.classes c on c.id=f."classId" order by c.sort_order,f.name,f.id offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from filtered),'records',coalesce(jsonb_agg(to_jsonb(page)-'sponsorDue'),'[]')) into result from page;
 return result;
end $$;

create or replace function public.student_detail(p_student uuid,p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform app_private.require_staff();
 return (select (to_jsonb(r)-'sponsorDue')||jsonb_build_object('registrationRequired',s.registration_due_marked,'reportCardRequired',s.report_card_due_marked,'reportCardDue',coalesce((select sum(app_private.balance(ch.id,(select period_order from public.academic_periods where id=p_period))) from public.charges ch join public.academic_periods cp on cp.id=ch.period_id where ch.student_id=s.id and ch.category='report_card' and cp.period_order<=(select period_order from public.academic_periods where id=p_period)),0),'repeating',e.repeating,'jean',e.jean)
 from app_private.register_rows(p_period) r join public.students s on s.id=r.id join public.student_enrollments e on e.student_id=r.id and e.period_id=p_period where r.id=p_student);
end $$;
