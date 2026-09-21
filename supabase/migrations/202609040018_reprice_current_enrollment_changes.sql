-- Reprice the current term when staff changes a billed student's class,
-- community, repeating status or Jean eligibility. The original billing
-- snapshot remains immutable; the difference is an audited charge adjustment.

create or replace function app_private.reprice_current_enrollment(p_student uuid,p_period uuid,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare
 enrollment public.student_enrollments;
 fee public.class_fee_rates;
 charge public.charges;
 weights jsonb;
 split jsonb;
 eligible boolean;
 current_total numeric;
 desired numeric;
 paid numeric;
 delta numeric;
 actor uuid;
begin
 select * into enrollment from public.student_enrollments where student_id=p_student and period_id=p_period;
 if not found or enrollment.status<>'active' then return; end if;

 select * into charge from public.charges
 where student_id=p_student and period_id=p_period and payer_type='parent' and category='tuition';
 if not found then return; end if;

 select * into fee from public.class_fee_rates where period_id=p_period and class_id=enrollment.class_id;
 if not found then raise exception 'Missing class fee configuration'; end if;
 select c.sponsorship_eligible and not enrollment.repeating into eligible from public.classes c where c.id=enrollment.class_id;
 select coalesce(jsonb_object_agg(sponsor_id,weight),'{}') into weights
 from public.community_sponsor_rates where period_id=p_period and community_id=enrollment.community_id;
 split:=app_private.split_tuition(fee.tuition,fee.parent_contribution,(select model from public.academic_periods where id=p_period),eligible,enrollment.jean,weights,enrollment.parent_override);
 desired:=(split->>'parent')::numeric;
 select charge.amount+coalesce(sum(a.delta),0) into current_total from public.charge_adjustments a where a.charge_id=charge.id;
 paid:=current_total-app_private.balance(charge.id);
 if desired<paid then raise exception 'The new fee (%) is below tuition already paid (%). Reverse or correct the payment before changing fee eligibility.',desired,paid; end if;
 delta:=desired-current_total;

 if delta<>0 then
   actor:=coalesce(auth.uid(),(select a.actor_id from public.audit_events a where a.action='save_student' and a.entity_id=p_student::text and a.actor_id is not null order by a.created_at desc limit 1));
   if actor is null then raise exception 'Could not identify the staff member who changed this enrollment'; end if;
   insert into public.charge_adjustments(charge_id,delta,reason,actor_id)
   values(charge.id,delta,p_reason,actor);
   perform app_private.audit('current_term_fee_reprice',charge.id::text,jsonb_build_object('amount',current_total),jsonb_build_object('amount',desired,'class_id',enrollment.class_id,'community_id',enrollment.community_id,'eligible',eligible,'weights',weights),p_reason);
 end if;
end $$;

create or replace function app_private.reprice_enrollment_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.school_state where active_period_id=new.period_id)
 and (old.class_id,old.community_id,old.repeating,old.jean) is distinct from (new.class_id,new.community_id,new.repeating,new.jean) then
   perform app_private.reprice_current_enrollment(new.student_id,new.period_id,'Current-term class or scholarship eligibility changed');
 end if;
 return new;
end $$;

drop trigger if exists reprice_current_enrollment_change on public.student_enrollments;
create trigger reprice_current_enrollment_change after update of class_id,community_id,repeating,jean on public.student_enrollments
for each row execute function app_private.reprice_enrollment_change();

-- Repair students whose current enrollment was already edited after billing.
do $$
declare row record;
begin
 for row in
   select e.student_id,e.period_id
   from public.student_enrollments e
   join public.school_state state on state.active_period_id=e.period_id
   join public.billing_snapshots b on b.student_id=e.student_id and b.period_id=e.period_id
   where e.status='active' and (
    b.details->'enrollment'->>'class_id' is distinct from e.class_id
    or b.details->'enrollment'->>'community_id' is distinct from e.community_id
    or coalesce((b.details->'enrollment'->>'repeating')::boolean,false) is distinct from e.repeating
    or coalesce((b.details->'enrollment'->>'jean')::boolean,false) is distinct from e.jean
   )
 loop
   perform app_private.reprice_current_enrollment(row.student_id,row.period_id,'Corrected after current-term class or scholarship eligibility change');
 end loop;
 perform app_private.bump();
end $$;
