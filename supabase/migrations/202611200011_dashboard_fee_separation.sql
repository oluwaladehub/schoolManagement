-- Disjoint dashboard buckets: tuition + RC, registration, graduation and old debt.
create or replace function public.dashboard_summary(p_period uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.require_staff();
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Choose an opened academic period'; end if;
 with chosen as (select period_order from public.academic_periods where id=p_period), ledger as (
   select c.student_id,c.category,c.period_id,
     case when c.category='opening_debt' or p.period_order<chosen.period_order then 'old'
       when c.category in ('tuition','report_card') then 'school' else c.category end bucket,
     c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0) expected,
     app_private.balance(c.id,chosen.period_order) outstanding
   from public.charges c join public.academic_periods p on p.id=c.period_id cross join chosen
   where c.payer_type='parent' and p.period_order<=chosen.period_order
 ), movements as (
   select case when c.category='opening_debt' or cp.period_order<chosen.period_order then 'old'
       when c.category in ('tuition','report_card') then 'school' else c.category end bucket,
     (case when r.posting_period_id=p_period then a.amount else 0 end)-
     (case when v.posting_period_id=p_period then a.amount else 0 end) amount
   from public.payment_allocations a join public.receipts r on r.id=a.receipt_id
   join public.charges c on c.id=a.charge_id join public.academic_periods cp on cp.id=c.period_id
   left join public.receipt_reversals v on v.receipt_id=r.id cross join chosen
   where r.payer_type='parent' and (r.posting_period_id=p_period or v.posting_period_id=p_period)
 ), amounts as (
   select coalesce(sum(expected) filter(where bucket='school'),0) school_charged,
     coalesce(sum(outstanding) filter(where bucket='school'),0) school_due,
     coalesce(sum(expected) filter(where bucket='registration'),0) registration_charged,
     coalesce(sum(outstanding) filter(where bucket='registration'),0) registration_due,
     coalesce(sum(expected) filter(where bucket='graduation'),0) graduation_charged,
     coalesce(sum(outstanding) filter(where bucket='graduation'),0) graduation_due,
     coalesce(sum(outstanding) filter(where bucket='old'),0) old_due,
     coalesce(sum(outstanding),0) total_due,
     count(distinct student_id) filter(where outstanding>0) owing
   from ledger
 ), collected as (
   select coalesce(sum(amount) filter(where bucket='school'),0) school,
     coalesce(sum(amount) filter(where bucket='registration'),0) registration,
     coalesce(sum(amount) filter(where bucket='graduation'),0) graduation,
     coalesce(sum(amount) filter(where bucket='old'),0) old,
     coalesce(sum(amount),0) total
   from movements
 ), roster as (
   select count(*) filter(where status='active') active_students,count(*) filter(where status='left') left_students
   from public.student_enrollments where period_id=p_period
 )
 select jsonb_build_object(
   'active_students',roster.active_students,'left_students',roster.left_students,
   'teachers',(select count(*) from public.teachers where is_active and is_teaching_staff),
   'owing_students',amounts.owing,
   'parent_charges',amounts.school_charged,'parent_collections',collected.school,'parent_outstanding',amounts.school_due,
   'registration_charges',amounts.registration_charged,'registration_collections',collected.registration,'registration_outstanding',amounts.registration_due,
   'graduation_charges',amounts.graduation_charged,'graduation_collections',collected.graduation,'graduation_outstanding',amounts.graduation_due,
   'old_debt',amounts.old_due,'old_debt_collected',collected.old,
   'total_outstanding',amounts.total_due,'all_collections',collected.total
 ) into result from amounts cross join collected cross join roster;
 return result;
end $$;

-- Keep the linked old-debt report consistent with net collections.
create or replace function public.old_debt_report(p_period uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.require_staff();
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Choose an opened academic period'; end if;
 with chosen as (
   select period_order from public.academic_periods where id=p_period
 ), debt_charges as (
   select c.id,c.student_id,
     case when cp.period_order=(select period_order from chosen)
       then c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0)
       else app_private.balance(c.id,(select period_order-1 from chosen)) end opening_amount,
     app_private.balance(c.id,(select period_order from chosen)) outstanding
   from public.charges c join public.academic_periods cp on cp.id=c.period_id
   where c.payer_type='parent' and cp.period_order<=(select period_order from chosen)
     and (c.category='opening_debt' or cp.period_order<(select period_order from chosen))
 ), debt_totals as (
   select student_id,sum(opening_amount) opening_debt,sum(outstanding) outstanding
   from debt_charges group by student_id
 ), receipt_payments as (
   select r.student_id,r.id,r.received_on,r.memo,sum(a.amount) amount,
     sum((case when r.posting_period_id=p_period then a.amount else 0 end)-(case when v.posting_period_id=p_period then a.amount else 0 end)) net,
     case when v.receipt_id is null then 'completed' else 'reversed' end status
   from public.payment_allocations a join public.receipts r on r.id=a.receipt_id
   left join public.receipt_reversals v on v.receipt_id=r.id
   where (r.posting_period_id=p_period or v.posting_period_id=p_period) and a.charge_id in(select id from debt_charges)
   group by r.student_id,r.id,r.received_on,r.memo,v.receipt_id
 ), student_payments as (
   select p.student_id,coalesce(sum(p.net),0) collected,
     jsonb_agg(jsonb_build_object('id',p.id,'date',p.received_on,'amount',p.amount,'memo',p.memo,'status',p.status)
       order by p.received_on desc,p.id desc) payments
   from receipt_payments p
   group by p.student_id
 ), student_totals as (
   select d.student_id,d.opening_debt,d.outstanding,coalesce(p.collected,0) collected,coalesce(p.payments,'[]'::jsonb) payments
   from debt_totals d left join student_payments p on p.student_id=d.student_id
 ), rows as (
   select st.id,st.admission_number "admissionNumber",st.name,coalesce(en.class_id,st.class_id) "classId",cl.name "className",
     totals.opening_debt "openingDebt",totals.collected "collectedThisPeriod",totals.outstanding,
     totals.payments,cl.sort_order
   from student_totals totals join public.students st on st.id=totals.student_id
   left join public.student_enrollments en on en.student_id=st.id and en.period_id=p_period
   join public.classes cl on cl.id=coalesce(en.class_id,st.class_id)
   where totals.opening_debt>0 or totals.collected>0 or totals.outstanding>0
 ), ordered as (
   select * from rows order by sort_order,name,id
 )
 select jsonb_build_object(
   'summary',jsonb_build_object(
     'openingDebt',coalesce(sum("openingDebt"),0),
     'collectedThisPeriod',coalesce(sum("collectedThisPeriod"),0),
     'outstanding',coalesce(sum(outstanding),0),
     'students',count(*)
   ),
   'records',coalesce(jsonb_agg(to_jsonb(ordered)-'sort_order'),'[]'::jsonb)
 ) into result from ordered;
 return result;
end $$;

select app_private.bump();
