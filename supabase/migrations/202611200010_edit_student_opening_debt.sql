-- Edit original imported debt without losing recorded payments.
create or replace function app_private.student_fee_totals(p_student uuid,p_period uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 with chosen as (select period_order from public.academic_periods where id=p_period), amounts as (
   select c.category,c.period_id,c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0) expected,
     app_private.balance(c.id,chosen.period_order) outstanding
   from public.charges c join public.academic_periods p on p.id=c.period_id cross join chosen
   where c.student_id=p_student and c.payer_type='parent' and p.period_order<=chosen.period_order
 ) select jsonb_build_object(
   'schoolFeeTotal',coalesce(sum(expected) filter(where period_id=p_period and category in ('tuition','report_card')),0),
   'schoolFeePaid',coalesce(sum(expected-outstanding) filter(where period_id=p_period and category in ('tuition','report_card')),0),
   'schoolFeeDue',coalesce(sum(outstanding) filter(where period_id=p_period and category in ('tuition','report_card')),0),
   'openingDebtAmount',coalesce(sum(expected) filter(where period_id=p_period and category='opening_debt'),0),
   'openingDebtPaid',coalesce(sum(expected-outstanding) filter(where period_id=p_period and category='opening_debt'),0),
   'registrationTotal',coalesce(sum(expected) filter(where category='registration'),0),
   'registrationCurrentDue',coalesce(sum(outstanding) filter(where period_id=p_period and category='registration'),0),
   'tuitionDue',coalesce(sum(outstanding) filter(where period_id=p_period and category='tuition'),0),
   'reportCardCurrentDue',coalesce(sum(outstanding) filter(where period_id=p_period and category='report_card'),0),
   'generalPaymentDue',coalesce(sum(outstanding) filter(where period_id=p_period and category<>'opening_debt'),0)
 ) from amounts
$$;

create function public.save_student_with_opening_debt(p_id uuid,p_record jsonb,p_opening_debt numeric,p_expected numeric) returns uuid
language plpgsql security definer set search_path='' as $$
declare active uuid; result uuid; current_amount numeric; paid numeric; difference numeric; remaining numeric;
 target uuid; snapshot uuid; item record; reduction numeric;
begin
 perform app_private.require_staff();
 select active_period_id into active from public.school_state where id for update;
 if p_id is null then raise exception 'Choose an existing student'; end if;
 if p_opening_debt is null or p_opening_debt<0 or p_opening_debt<>round(p_opening_debt,2) then
   raise exception 'Old debt must be zero or a positive amount in exact kobo';
 end if;
 perform 1 from public.charges where student_id=p_id and period_id=active and category='opening_debt' and payer_type='parent' for update;
 select coalesce(sum(c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0)),0),
   coalesce(sum(c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0)-app_private.balance(c.id)),0)
 into current_amount,paid from public.charges c where c.student_id=p_id and c.period_id=active and c.category='opening_debt' and c.payer_type='parent';
 if current_amount is distinct from p_expected then raise exception 'The old-debt amount changed. Reopen this student before saving.'; end if;
 if p_opening_debt<paid then raise exception 'Old debt cannot be below the amount already paid (%). Correct that payment first.',paid; end if;
 result:=public.save_student(p_id,p_record);
 difference:=p_opening_debt-current_amount;
 if difference<>0 then
   select id into target from public.charges where student_id=p_id and period_id=active and category='opening_debt' and payer_type='parent' order by created_at,id limit 1;
   if target is null then
     select id into snapshot from public.billing_snapshots where student_id=p_id and period_id=active;
     if snapshot is null then raise exception 'Approve the fee schedule before adding old debt'; end if;
     insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount)
     values(p_id,active,snapshot,'parent','opening_debt',p_opening_debt);
   elsif difference>0 then
     insert into public.charge_adjustments(charge_id,delta,reason,actor_id)
     values(target,difference,'Old debt corrected in the student record',auth.uid());
   else
     remaining:=-difference;
     for item in select c.id,app_private.balance(c.id) outstanding from public.charges c
       where c.student_id=p_id and c.period_id=active and c.category='opening_debt' and c.payer_type='parent' order by c.created_at desc,c.id desc loop
       reduction:=least(remaining,item.outstanding);
       if reduction>0 then
         insert into public.charge_adjustments(charge_id,delta,reason,actor_id)
         values(item.id,-reduction,'Old debt corrected in the student record',auth.uid());
         remaining:=remaining-reduction;
       end if;
       exit when remaining=0;
     end loop;
     if remaining<>0 then raise exception 'Old-debt correction could not be reconciled'; end if;
   end if;
   perform app_private.audit('opening_debt_correction',p_id::text,jsonb_build_object('amount',current_amount),
     jsonb_build_object('amount',p_opening_debt,'paid',paid,'period',active),'Staff corrected imported old debt in the student record');
   perform app_private.bump();
 end if;
 return result;
end $$;
revoke all on function public.save_student_with_opening_debt(uuid,jsonb,numeric,numeric) from public,anon;
grant execute on function public.save_student_with_opening_debt(uuid,jsonb,numeric,numeric) to authenticated;
select app_private.bump();
