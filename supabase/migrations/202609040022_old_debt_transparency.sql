-- Staff transparency report for brought-forward debt and the receipts that
-- reduced it in a selected academic period.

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
     case when v.receipt_id is null then 'completed' else 'reversed' end status
   from public.payment_allocations a join public.receipts r on r.id=a.receipt_id
   left join public.receipt_reversals v on v.receipt_id=r.id
   where r.posting_period_id=p_period and a.charge_id in(select id from debt_charges)
   group by r.student_id,r.id,r.received_on,r.memo,v.receipt_id
 ), student_payments as (
   select p.student_id,coalesce(sum(p.amount) filter(where p.status='completed'),0) collected,
     jsonb_agg(jsonb_build_object('id',p.id,'date',p.received_on,'amount',p.amount,'memo',p.memo,'status',p.status)
       order by p.received_on desc,p.id desc) payments
   from receipt_payments p
   group by p.student_id
 ), student_totals as (
   select d.student_id,d.opening_debt,d.outstanding,coalesce(p.collected,0) collected,coalesce(p.payments,'[]'::jsonb) payments
   from debt_totals d left join student_payments p on p.student_id=d.student_id
 ), rows as (
   select st.id,st.admission_number "admissionNumber",st.name,en.class_id "classId",cl.name "className",
     totals.opening_debt "openingDebt",totals.collected "collectedThisPeriod",totals.outstanding,
     totals.payments,cl.sort_order
   from student_totals totals join public.students st on st.id=totals.student_id
   join public.student_enrollments en on en.student_id=st.id and en.period_id=p_period
   join public.classes cl on cl.id=en.class_id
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

revoke all on function public.old_debt_report(uuid) from public,anon,authenticated;
grant execute on function public.old_debt_report(uuid) to authenticated;

create or replace function public.dashboard_summary(p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; collections numeric; old_collections numeric;
begin
 perform app_private.require_staff();
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Choose an opened academic period'; end if;
 select coalesce(sum(amount),0) into collections from public.receipts where posting_period_id=p_period and payer_type='parent';
 select collections-coalesce(sum(r.amount),0) into collections from public.receipt_reversals v join public.receipts r on r.id=v.receipt_id where v.posting_period_id=p_period and r.payer_type='parent';
 select coalesce(sum(a.amount),0) into old_collections
 from public.payment_allocations a join public.receipts r on r.id=a.receipt_id join public.charges c on c.id=a.charge_id
 join public.academic_periods cp on cp.id=c.period_id join public.academic_periods selected on selected.id=p_period
 left join public.receipt_reversals v on v.receipt_id=r.id
 where r.posting_period_id=p_period and v.receipt_id is null and (c.category='opening_debt' or cp.period_order<selected.period_order);
 select jsonb_build_object('active_students',count(*) filter(where status='active'),'left_students',count(*) filter(where status='left'),
 'owing_students',count(*) filter(where "parentDue">0),'parent_outstanding',coalesce(sum("parentDue"),0),'old_debt',coalesce(sum("oldDebt"),0),
 'old_debt_collected',old_collections,'parent_collections',collections,'teachers',(select count(*) from public.teachers where is_active and is_teaching_staff),
 'parent_charges',(select coalesce(sum(c.amount+coalesce((select sum(delta) from public.charge_adjustments where charge_id=c.id),0)),0) from public.charges c where period_id=p_period and payer_type='parent' and category<>'opening_debt'))
 into result from app_private.register_rows(p_period);
 return result;
end $$;

select app_private.bump();
