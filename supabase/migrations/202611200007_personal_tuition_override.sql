-- An individual, current-term tuition increase; class fee schedules are unchanged.
alter table public.student_enrollments
 add column tuition_override numeric(14,2) check(tuition_override>=0),
 add column tuition_override_version bigint not null default 1;

create function public.student_tuition_setting(p_student uuid,p_period uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare enrollment public.student_enrollments; fee public.class_fee_rates; standard numeric;
 weights jsonb; split jsonb; charged numeric; paid numeric;
begin
 perform app_private.require_staff();
 select * into enrollment from public.student_enrollments where student_id=p_student and period_id=p_period;
 if not found then raise exception 'Student enrollment not found'; end if;
 select * into fee from public.class_fee_rates where class_id=enrollment.class_id and period_id=p_period;
 if not found then raise exception 'Set up the class fee schedule first'; end if;
 select coalesce(jsonb_object_agg(sponsor_id,weight),'{}') into weights from public.community_sponsor_rates where period_id=p_period and community_id=enrollment.community_id;
 split:=app_private.split_tuition(fee.tuition,fee.parent_contribution,(select model from public.academic_periods where id=p_period),
   (select sponsorship_eligible from public.classes where id=enrollment.class_id) and not enrollment.repeating,enrollment.jean,weights,enrollment.parent_override);
 standard:=(split->>'parent')::numeric;
 select c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0),
   c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0)-app_private.balance(c.id)
 into charged,paid from public.charges c where c.student_id=p_student and c.period_id=p_period and c.category='tuition' and c.payer_type='parent';
 return jsonb_build_object('standard',standard,'override',enrollment.tuition_override,'charged',coalesce(charged,enrollment.tuition_override,standard),'paid',coalesce(paid,0),'version',enrollment.tuition_override_version);
end $$;
revoke all on function public.student_tuition_setting(uuid,uuid) from public,anon;
grant execute on function public.student_tuition_setting(uuid,uuid) to authenticated;

create function public.set_student_tuition_override(p_student uuid,p_period uuid,p_expected bigint,p_amount numeric) returns void
language plpgsql security definer set search_path='' as $$
declare enrollment public.student_enrollments; settings jsonb;
begin
 perform app_private.require_staff();
 perform 1 from public.school_state where id for update;
 if p_period is distinct from (select active_period_id from public.school_state) then raise exception 'Only the active term can be changed. Refresh the student record.'; end if;
 select * into enrollment from public.student_enrollments where student_id=p_student and period_id=p_period for update;
 if not found or enrollment.status<>'active' then raise exception 'Choose an active enrolled student'; end if;
 if enrollment.tuition_override_version is distinct from p_expected then raise exception 'The personal tuition setting changed. Reload before saving.'; end if;
 if p_amount is not null and (p_amount<0 or p_amount<>round(p_amount,2)) then raise exception 'Enter a non-negative tuition amount in exact kobo'; end if;
 settings:=public.student_tuition_setting(p_student,p_period);
 if p_amount is not null and p_amount<(settings->>'standard')::numeric then raise exception 'The custom amount must be at least the normal tuition contribution (%)',(settings->>'standard')::numeric; end if;
 if coalesce(p_amount,(settings->>'standard')::numeric)<(settings->>'paid')::numeric then raise exception 'This amount is below tuition already paid. Correct the payment first.'; end if;
 update public.student_enrollments set tuition_override=p_amount,tuition_override_version=tuition_override_version+1
 where student_id=p_student and period_id=p_period;
 perform app_private.audit('personal_tuition_override',p_student::text,jsonb_build_object('amount',enrollment.tuition_override),
   jsonb_build_object('amount',p_amount,'period',p_period,'standard',settings->'standard'),'Staff explicitly changed this student current-term tuition');
 perform app_private.bump();
end $$;
revoke all on function public.set_student_tuition_override(uuid,uuid,bigint,numeric) from public,anon;
grant execute on function public.set_student_tuition_override(uuid,uuid,bigint,numeric) to authenticated;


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
 if enrollment.tuition_override is not null and enrollment.tuition_override<(split->>'parent')::numeric then raise exception 'Clear or increase the personal tuition override before changing fee eligibility'; end if;
 desired:=coalesce(enrollment.tuition_override,(split->>'parent')::numeric);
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
 and (old.class_id,old.community_id,old.repeating,old.jean,old.tuition_override) is distinct from (new.class_id,new.community_id,new.repeating,new.jean,new.tuition_override) then
   perform app_private.reprice_current_enrollment(new.student_id,new.period_id,'Current-term class, scholarship or personal tuition setting changed');
 end if;
 return new;
end $$;
drop trigger reprice_current_enrollment_change on public.student_enrollments;
create trigger reprice_current_enrollment_change after update of class_id,community_id,repeating,jean,tuition_override on public.student_enrollments
for each row execute function app_private.reprice_enrollment_change();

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
 split:=jsonb_set(split,'{parent}',to_jsonb(coalesce(e.tuition_override,(split->>'parent')::numeric)));
 insert into public.billing_snapshots(student_id,period_id,configuration_version,details)
 values(p_student,p_period,p.config_version,jsonb_build_object('enrollment',to_jsonb(e),'rates',to_jsonb(f),'model',p.model,'weights',weights,'allocation',split,'eligible',eligible,'accounting','student_fees_only','report_card_amount',p.report_card_amount,'tuition_override',e.tuition_override)) returning id into snapshot;
 insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','tuition',(split->>'parent')::numeric);
 if not (select registered_before from public.students where id=p_student) and not exists(select 1 from public.charges where student_id=p_student and category='registration') then
   insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','registration',p.registration_amount);
 end if;
 if card>0 then insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','report_card',card); end if;
 if p.term=3 and f.graduation>0 then insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','graduation',f.graduation); end if;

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
   parent_total:=parent_total+coalesce(e.tuition_override,(split->>'parent')::numeric)+reg+case when p.term=3 then f.graduation else 0 end+coalesce(app_private.report_card_due(e.student_id,p.id),0);
 end loop;
 return jsonb_build_object('enrolled',count_students,'unbilled',unbilled,'parent_charges',parent_total,'configuration_version',p.config_version);
end $$;

create or replace function app_private.project_enrollments(p_target uuid,p_exceptions jsonb) returns setof public.student_enrollments
language plpgsql stable security definer set search_path='' as $$
declare source public.academic_periods; target public.academic_periods; e public.student_enrollments; ex jsonb; next_class text; new_session boolean;
begin
 select p.* into source from public.academic_periods p join public.school_state s on s.active_period_id=p.id;
 select * into target from public.academic_periods where id=p_target;
 if not found or target.status<>'draft' or target.period_order<>source.period_order+1 then raise exception 'Only the immediately following period can be declared'; end if;
 if p_exceptions is null or jsonb_typeof(p_exceptions)<>'object' then raise exception 'Exceptions must be keyed by student ID'; end if;
 if exists(select 1 from jsonb_object_keys(p_exceptions) k where not exists(select 1 from public.student_enrollments where period_id=source.id and student_id::text=k and status='active')) then raise exception 'Unknown or inactive promotion exception'; end if;
 new_session:=target.session<>source.session;
 for e in select * from public.student_enrollments where period_id=source.id and status='active' order by student_id loop
   ex:=coalesce(p_exceptions->e.student_id::text,'{}');
   if exists(select 1 from jsonb_object_keys(ex) k where k not in ('action','class_id','jean','parent_override','override_reason','repeating')) then raise exception 'Unknown promotion option'; end if;
   if ex ? 'action' and ex->>'action' not in ('promote','repeat','leave','graduate','place') then raise exception 'Invalid promotion action'; end if;
   if not new_session and (ex ?| array['action','class_id']) then raise exception 'Promotion actions require a new session'; end if;
   if new_session then
     select next_class_id into next_class from public.classes where id=e.class_id;
     e.repeating:=coalesce(ex->>'action','promote')='repeat';
     if ex->>'action'='leave' then e.status:='left';
     elsif ex->>'action'='graduate' or (coalesce(ex->>'action','promote')='promote' and next_class is null) then e.status:='graduated';
     elsif ex->>'action'='place' then
       if not exists(select 1 from public.classes where id=ex->>'class_id') then raise exception 'Choose a valid placement class'; end if;
       e.class_id:=ex->>'class_id';
     elsif not e.repeating then e.class_id:=next_class;
     end if;
     if e.status='active' then e.age:=e.age+1; end if;
   elsif ex ? 'repeating' then e.repeating:=(ex->>'repeating')::boolean;
   end if;
   -- Overrides are term-specific; Jean continues unless reviewed off.
   if (ex->>'parent_override')::numeric<>round((ex->>'parent_override')::numeric,2) then raise exception 'Use exact kobo amounts for overrides'; end if;
   e.tuition_override:=null; e.tuition_override_version:=1;
   e.parent_override:=(ex->>'parent_override')::numeric; e.override_reason:=ex->>'override_reason';
   if e.parent_override is not null and coalesce(length(trim(e.override_reason)),0)<5 then raise exception 'Override requires a reason'; end if;
   e.jean:=coalesce((ex->>'jean')::boolean,e.jean); e.period_id:=p_target;
   return next e;
 end loop;
end $$;

select app_private.bump();
