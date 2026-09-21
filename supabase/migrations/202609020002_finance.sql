-- All money is NUMERIC in naira, rounded once to deterministic kobo allocations.
create function app_private.split_tuition(p_gross numeric,p_parent numeric,p_model text,p_eligible boolean,
 p_jean boolean,p_weights jsonb,p_override numeric default null) returns jsonb
language plpgsql immutable set search_path='' as $$
declare total_weight numeric; parent_due numeric; sponsor_total numeric; allocated numeric:=0;
 item record; n integer; i integer:=0; amount numeric; shares jsonb:='{}';
begin
 if p_gross<0 or p_gross<>round(p_gross,2) or p_parent<0 or p_parent>p_gross or p_model not in ('A','B') then raise exception 'Invalid tuition configuration'; end if;
 select coalesce(sum(value::numeric),0),count(*) into total_weight,n from jsonb_each_text(p_weights) where value::numeric>0;
 if total_weight>100 or exists(select 1 from jsonb_each_text(p_weights) where value::numeric<0) then raise exception 'Invalid sponsor weights'; end if;
 if p_override is not null and (p_override<0 or p_override>p_gross or p_override<>round(p_override,2)) then raise exception 'Invalid parent override'; end if;
 if p_jean and p_override is not null then raise exception 'Jean and parent overrides cannot be combined'; end if;
 if p_eligible and p_jean then return jsonb_build_object('parent',0,'sponsors',jsonb_build_object('jean',p_gross),'gross',p_gross); end if;
 if not p_eligible or total_weight=0 then
   if p_override is not null and p_override<p_gross then raise exception 'Reduced contribution requires an eligible sponsor'; end if;
   return jsonb_build_object('parent',p_gross,'sponsors','{}'::jsonb,'gross',p_gross);
 end if;
 parent_due:=coalesce(p_override,case when p_model='A' then p_gross-round(p_gross*total_weight/100,2) else p_parent end);
 sponsor_total:=p_gross-parent_due;
 -- Stable sponsor-id order. Final sponsor receives the rounding residue.
 for item in select key,value::numeric weight from jsonb_each_text(p_weights) where value::numeric>0 order by key loop
   i:=i+1;
   amount:=case when i=n then sponsor_total-allocated else least(sponsor_total-allocated,round(sponsor_total*item.weight/total_weight,2)) end;
   allocated:=allocated+amount;
   shares:=shares||jsonb_build_object(item.key,amount);
 end loop;
 return jsonb_build_object('parent',parent_due,'sponsors',shares,'gross',p_gross);
end $$;

create function app_private.balance(p_charge uuid,p_order integer default 2147483647) returns numeric
language sql stable security definer set search_path='' as $$
 select c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0)
 -coalesce((select sum(a.amount) from public.payment_allocations a join public.receipts r on r.id=a.receipt_id
 join public.academic_periods p on p.id=r.posting_period_id
 where a.charge_id=c.id and p.period_order<=p_order and not exists(
 select 1 from public.receipt_reversals v join public.academic_periods vp on vp.id=v.posting_period_id where v.receipt_id=r.id and vp.period_order<=p_order)),0)
 from public.charges c where c.id=p_charge
$$;

create function app_private.bill_student(p_student uuid,p_period uuid) returns void
language plpgsql security definer set search_path='' as $$
declare e public.student_enrollments; p public.academic_periods; f public.class_fee_rates;
 weights jsonb; split jsonb; snapshot uuid; sponsor record; eligible boolean;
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
 values(p_student,p_period,p.config_version,jsonb_build_object('enrollment',to_jsonb(e),'rates',to_jsonb(f),'model',p.model,'weights',weights,'allocation',split)) returning id into snapshot;
 insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','tuition',(split->>'parent')::numeric);
 if not (select registered_before from public.students where id=p_student) and not exists(select 1 from public.charges where student_id=p_student and category='registration') then
   insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','registration',p.registration_amount);
 end if;
 if p.term=3 and f.graduation>0 then insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount) values(p_student,p_period,snapshot,'parent','graduation',f.graduation); end if;
 for sponsor in select key,value::numeric amount from jsonb_each_text(split->'sponsors') loop
   insert into public.charges(student_id,period_id,snapshot_id,payer_type,sponsor_id,category,amount) values(p_student,p_period,snapshot,'sponsor',sponsor.key,'tuition',sponsor.amount);
 end loop;
end $$;

create function public.save_fee_configuration(p_period uuid,p_version bigint,p_model text,p_registration numeric,p_rates jsonb,p_weights jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare p public.academic_periods; item jsonb;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 select * into p from public.academic_periods where id=p_period for update;
 if not found or p.approved_at is not null or p.status='closed' then raise exception 'Only unapproved schedules may be edited'; end if;
 if p.config_version<>p_version then raise exception 'Schedule changed; refresh and review'; end if;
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
 update public.academic_periods set model=p_model,registration_amount=p_registration,config_version=config_version+1 where id=p_period;
 perform app_private.audit('fee_configuration',p_period::text,to_jsonb(p),jsonb_build_object('rates',p_rates,'weights',p_weights,'model',p_model,'registration',p_registration));
 perform app_private.bump();
end $$;

create function public.approve_fee_configuration(p_period uuid,p_version bigint) returns void
language plpgsql security definer set search_path='' as $$
declare p public.academic_periods; s record;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 select * into p from public.academic_periods where id=p_period for update;
 if not found or p.status='closed' or p.config_version<>p_version or p.approved_at is not null then raise exception 'Schedule changed or already approved; refresh'; end if;
 if (select count(*) from public.class_fee_rates where period_id=p_period)<>(select count(*) from public.classes) then raise exception 'Incomplete fee schedule'; end if;
 update public.academic_periods set approved_at=now(),approved_by=auth.uid() where id=p_period;
 if p.status='active' then
   for s in select student_id from public.student_enrollments where period_id=p_period and status='active' loop perform app_private.bill_student(s.student_id,p_period); end loop;
 end if;
 perform app_private.audit('approve_fees',p_period::text,to_jsonb(p)); perform app_private.bump();
end $$;

create function public.record_payment(p_request uuid,p_payer text,p_student uuid,p_sponsor text,p_amount numeric,p_date date,p_memo text default '') returns uuid
language plpgsql security definer set search_path='' as $$
declare payload jsonb; existing public.receipts; active uuid; receipt uuid; outstanding numeric; remaining numeric:=p_amount; c record; allocation numeric;
begin
 perform app_private.require_staff(); select active_period_id into active from public.school_state where id for update;
 payload:=jsonb_build_object('payer',p_payer,'student',p_student,'sponsor',p_sponsor,'amount',p_amount,'date',p_date,'memo',p_memo);
 select * into existing from public.receipts where request_id=p_request;
 if found then if existing.request_payload<>payload then raise exception 'Request key was used for a different payment'; end if; return existing.id; end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_date is null or p_date>current_date then raise exception 'Invalid payment amount or date'; end if;
 if not ((p_payer='parent' and p_student is not null and p_sponsor is null) or (p_payer='sponsor' and p_sponsor is not null and p_student is null)) then raise exception 'Choose exactly one payer'; end if;
 select coalesce(sum(app_private.balance(id)),0) into outstanding from public.charges where payer_type=p_payer and ((p_payer='parent' and student_id=p_student) or (p_payer='sponsor' and sponsor_id=p_sponsor));
 if p_amount>outstanding then raise exception 'Payment exceeds outstanding balance (%)',outstanding; end if;
 insert into public.receipts(request_id,request_payload,payer_type,student_id,sponsor_id,posting_period_id,amount,received_on,memo,created_by)
 values(p_request,payload,p_payer,p_student,p_sponsor,active,p_amount,p_date,p_memo,auth.uid()) returning id into receipt;
 for c in select ch.id,app_private.balance(ch.id) due from public.charges ch join public.academic_periods p on p.id=ch.period_id
 where ch.payer_type=p_payer and ((p_payer='parent' and ch.student_id=p_student) or (p_payer='sponsor' and ch.sponsor_id=p_sponsor))
 order by p.period_order,case ch.category when 'registration' then 0 when 'tuition' then 1 when 'graduation' then 2 else -1 end,ch.created_at,ch.id loop
   allocation:=least(remaining,c.due);
   if allocation>0 then insert into public.payment_allocations values(receipt,c.id,allocation); remaining:=remaining-allocation; end if;
   exit when remaining=0;
 end loop;
 if remaining<>0 then raise exception 'Allocation failed to reconcile'; end if;
 perform app_private.audit('payment',receipt::text,null,payload); perform app_private.bump(); return receipt;
end $$;

create function public.reverse_receipt(p_receipt uuid,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare active uuid;
begin
 perform app_private.require_staff(true); select active_period_id into active from public.school_state where id for update;
 insert into public.receipt_reversals(receipt_id,posting_period_id,reason,actor_id) values(p_receipt,active,p_reason);
 perform app_private.audit('reverse_receipt',p_receipt::text,null,null,p_reason); perform app_private.bump();
end $$;
create function public.adjust_charge(p_charge uuid,p_delta numeric,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare charge public.charges; snapshot jsonb; split jsonb; target_parent numeric; sponsor_row record; sponsor_delta numeric;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 select * into charge from public.charges where id=p_charge;
 if not found then raise exception 'Charge not found'; end if;
 if p_delta is null or p_delta=0 or p_delta<>round(p_delta,2) or app_private.balance(p_charge)+p_delta<0 then raise exception 'Invalid adjustment or adjustment would overpay charge; reverse receipt first'; end if;
 if charge.category='tuition' then
   if charge.payer_type<>'parent' then raise exception 'Correct parent tuition; sponsor shares are recalculated together'; end if;
   select details into snapshot from public.billing_snapshots where id=charge.snapshot_id;
   if snapshot is null then raise exception 'Missing approved billing snapshot'; end if;
   select charge.amount+coalesce(sum(delta),0)+p_delta into target_parent from public.charge_adjustments where charge_id=p_charge;
   split:=app_private.split_tuition((snapshot->'allocation'->>'gross')::numeric,(snapshot->'rates'->>'parent_contribution')::numeric,snapshot->>'model',
     (select sponsorship_eligible from public.classes where id=snapshot->'enrollment'->>'class_id') and not (snapshot->'enrollment'->>'repeating')::boolean,
     (snapshot->'enrollment'->>'jean')::boolean,snapshot->'weights',target_parent);
   -- Apply linked sponsor adjustments in the same transaction, using the frozen
   -- sponsor matrix, not today's demographic settings. Cash is not fabricated.
   for sponsor_row in select ch.* from public.charges ch where ch.snapshot_id=charge.snapshot_id and ch.payer_type='sponsor' loop
     select coalesce((split->'sponsors'->>sponsor_row.sponsor_id)::numeric,0)-sponsor_row.amount-coalesce(sum(delta),0) into sponsor_delta from public.charge_adjustments where charge_id=sponsor_row.id;
     if app_private.balance(sponsor_row.id)+sponsor_delta<0 then raise exception 'Sponsor share is already paid; reverse affected sponsor receipts before correcting'; end if;
     if sponsor_delta<>0 then insert into public.charge_adjustments(charge_id,delta,reason,actor_id) values(sponsor_row.id,sponsor_delta,p_reason,auth.uid()); end if;
   end loop;
 end if;
 insert into public.charge_adjustments(charge_id,delta,reason,actor_id) values(p_charge,p_delta,p_reason,auth.uid());
 perform app_private.audit('adjust_charge',p_charge::text,null,jsonb_build_object('delta',p_delta,'reconciled_tuition',split),p_reason); perform app_private.bump();
end $$;

grant execute on function public.save_fee_configuration(uuid,bigint,text,numeric,jsonb,jsonb),public.approve_fee_configuration(uuid,bigint),public.record_payment(uuid,text,uuid,text,numeric,date,text),public.reverse_receipt(uuid,text),public.adjust_charge(uuid,numeric,text) to authenticated;
