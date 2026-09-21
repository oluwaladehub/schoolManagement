create function public.school_context() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform app_private.require_staff();
 return jsonb_build_object('state',(select to_jsonb(s) from public.school_state s),
 'periods',(select jsonb_agg(p order by period_order desc) from public.academic_periods p),
 'classes',(select jsonb_agg(c order by sort_order) from public.classes c),
 'communities',(select jsonb_agg(c order by name) from public.communities c),
 'sponsors',(select jsonb_agg(s order by name) from public.sponsors s));
end $$;

create function app_private.register_rows(p_period uuid) returns table(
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
 coalesce(sum(app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent'),0) parent_due,
 coalesce(sum(app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='sponsor'),0) sponsor_due
 from public.charges c join public.academic_periods p on p.id=c.period_id,chosen where p.period_order<=chosen.period_order group by c.student_id
 ) select s.id,s.admission_number,s.name,s.gender,e.age,e.class_id,c.name,m.name,e.status,e.status='left',s.comment,g.name,coalesce(g.phone_numbers,'{}'),
 coalesce(f.reg_paid,0),coalesce(f.fee_paid,0),coalesce(f.reg_due,0),coalesce(f.old_debt,0),coalesce(f.parent_due,0),coalesce(f.sponsor_due,0)
 from enrolled e join public.students s on s.id=e.student_id join public.classes c on c.id=e.class_id join public.communities m on m.id=e.community_id
 left join public.guardians g on g.id=s.guardian_id left join money f on f.student_id=s.id
$$;

create function public.student_register(p_period uuid,p_offset integer default 0,p_limit integer default 100,p_search text default '',p_class text default '',p_gender text default '',p_balance text default '') returns jsonb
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
 select jsonb_build_object('total',(select count(*) from filtered),'records',coalesce(jsonb_agg(page),'[]')) into result from page;
 return result;
end $$;

create function public.student_history(p_student uuid,p_kind text,p_offset integer default 0,p_limit integer default 100) returns jsonb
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
   select count(*) into total from public.payment_allocations a join public.charges c on c.id=a.charge_id where c.student_id=p_student;
   select coalesce(jsonb_agg(x),'[]') into rows from (select r.id::text||'/'||c.id::text id,r.id "receiptId",a.amount,c.category,r.payer_type "payerType",r.sponsor_id "sponsorId",r.received_on date,p.session,'Term '||p.term term,
   sp.session||' / Term '||sp.term "sourcePeriod",case when v.receipt_id is null then 'completed' else 'reversed' end status,r.memo
   from public.payment_allocations a join public.charges c on c.id=a.charge_id join public.receipts r on r.id=a.receipt_id join public.academic_periods p on p.id=r.posting_period_id join public.academic_periods sp on sp.id=c.period_id left join public.receipt_reversals v on v.receipt_id=r.id
   where c.student_id=p_student order by r.created_at desc,r.id,c.id offset p_offset limit p_limit) x;
 elsif p_kind='charges' then
   select count(*) into total from public.charges where student_id=p_student;
   select coalesce(jsonb_agg(x),'[]') into rows from (select c.*,app_private.balance(c.id) outstanding,p.session,'Term '||p.term term,
   coalesce((select jsonb_agg(a order by a.created_at) from public.charge_adjustments a where a.charge_id=c.id),'[]') adjustments
   from public.charges c join public.academic_periods p on p.id=c.period_id where c.student_id=p_student order by p.period_order desc,c.id offset p_offset limit p_limit) x;
 elsif p_kind='enrollments' then
   select count(*) into total from public.student_enrollments where student_id=p_student;
   select coalesce(jsonb_agg(x),'[]') into rows from (select e.*,p.session,p.term,c.name "className",m.name community,b.details billing
   from public.student_enrollments e join public.academic_periods p on p.id=e.period_id join public.classes c on c.id=e.class_id join public.communities m on m.id=e.community_id left join public.billing_snapshots b on b.student_id=e.student_id and b.period_id=e.period_id
   where e.student_id=p_student order by p.period_order desc offset p_offset limit p_limit) x;
 else raise exception 'Unknown history kind'; end if;
 return jsonb_build_object('records',rows,'total',total,'summaries',summaries);
end $$;

create function public.dashboard_summary(p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; collections numeric; sponsor_cash numeric;
begin
 perform app_private.require_staff();
 select coalesce(sum(amount) filter(where payer_type='parent'),0),coalesce(sum(amount) filter(where payer_type='sponsor'),0) into collections,sponsor_cash from public.receipts where posting_period_id=p_period;
 select collections-coalesce(sum(r.amount) filter(where r.payer_type='parent'),0),sponsor_cash-coalesce(sum(r.amount) filter(where r.payer_type='sponsor'),0) into collections,sponsor_cash from public.receipt_reversals v join public.receipts r on r.id=v.receipt_id where v.posting_period_id=p_period;
 select jsonb_build_object('active_students',count(*) filter(where status='active'),'left_students',count(*) filter(where status='left'),
 'owing_students',count(*) filter(where "parentDue">0),'parent_outstanding',coalesce(sum("parentDue"),0),'sponsor_outstanding',coalesce(sum("sponsorDue"),0),'old_debt',coalesce(sum("oldDebt"),0),
 'parent_collections',collections,'sponsor_collections',sponsor_cash,'teachers',(select count(*) from public.teachers where is_active),
 'parent_charges',(select coalesce(sum(c.amount+coalesce((select sum(delta) from public.charge_adjustments where charge_id=c.id),0)),0) from public.charges c where period_id=p_period and payer_type='parent'),
 'sponsor_commitments',(select coalesce(sum(c.amount+coalesce((select sum(delta) from public.charge_adjustments where charge_id=c.id),0)),0) from public.charges c where period_id=p_period and payer_type='sponsor')) into result from app_private.register_rows(p_period);
 return result;
end $$;

grant execute on function public.school_context(),public.student_register(uuid,integer,integer,text,text,text,text),public.student_history(uuid,text,integer,integer),public.dashboard_summary(uuid) to authenticated;

-- Both portals subscribe to these same tables. Polling remains a fallback.
do $$ declare t text; begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
 foreach t in array array['school_state','academic_periods','students','student_enrollments','guardians','teachers','class_fee_rates','community_sponsor_rates','billing_snapshots','charges','charge_adjustments','receipts','receipt_reversals','payment_allocations','results','profiles'] loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t); end if;
 end loop;
 end if;
end $$;
