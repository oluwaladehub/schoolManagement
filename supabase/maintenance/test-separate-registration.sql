begin;
do $$
declare chosen uuid; earlier uuid; pupil uuid:=gen_random_uuid(); actor uuid; totals jsonb;
 receipt uuid; request_id uuid:=gen_random_uuid(); reg uuid; school uuid; old uuid;
begin
 select id into actor from public.profiles where role='admin' and is_active limit 1;
 if actor is null then raise exception 'No active administrator available'; end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 insert into public.academic_periods(session,term,status) values('2097/2098',1,'draft') returning id into earlier;
 insert into public.academic_periods(session,term,status) values('2097/2098',2,'draft') returning id into chosen;
 update public.school_state set active_period_id=chosen where id;
 insert into public.students(id,admission_number,name,gender,age,class_id,community_id)
 values(pupil,'REGTEST'||upper(replace(pupil::text,'-','')),'Fee separation test','Female',8,'basic-2','ikot-ebak');
 insert into public.student_enrollments(student_id,period_id,class_id,community_id,age,status)
 values(pupil,chosen,'basic-2','ikot-ebak',8,'active');
 insert into public.charges(student_id,period_id,payer_type,category,amount) values(pupil,chosen,'parent','tuition',6000) returning id into school;
 insert into public.charges(student_id,period_id,payer_type,category,amount) values(pupil,chosen,'parent','report_card',500);
 insert into public.charges(student_id,period_id,payer_type,category,amount) values(pupil,chosen,'parent','registration',1000) returning id into reg;
 insert into public.charges(student_id,period_id,payer_type,category,amount) values(pupil,chosen,'parent','opening_debt',2000) returning id into old;
 insert into public.charges(student_id,period_id,payer_type,category,amount) values(pupil,earlier,'parent','tuition',3000);
 totals:=public.student_detail(pupil,chosen);
 if (totals->>'schoolFeeTotal')::numeric<>6500 or (totals->>'registrationTotal')::numeric<>1000
   or (totals->>'generalPaymentDue')::numeric<>7500 or (totals->>'oldDebt')::numeric<>5000 then raise exception 'Initial fee separation failed: %',totals; end if;
 receipt:=public.record_payment(request_id,'parent',pupil,null,500,null,'','registration');
 if (select received_on from public.receipts where id=receipt)<>(clock_timestamp() at time zone 'Africa/Lagos')::date
   or (select created_at from public.receipts where id=receipt) is null then raise exception 'Automatic timestamp missing'; end if;
 if public.record_payment(request_id,'parent',pupil,null,500,null,'','registration')<>receipt then raise exception 'Retry created a second receipt'; end if;
 totals:=public.student_detail(pupil,chosen);
 if (totals->>'registrationPaid')::numeric<>500 or (totals->>'schoolFeePaid')::numeric<>0
   or (totals->>'schoolFeeDue')::numeric<>6500 or (totals->>'oldDebt')::numeric<>5000 then raise exception 'Registration mixed into school fee totals'; end if;
 perform public.record_payment(gen_random_uuid(),'parent',pupil,null,6000,null,'','tuition');
 perform public.record_payment(gen_random_uuid(),'parent',pupil,null,500,null,'','report_card');
 perform public.record_payment(gen_random_uuid(),'parent',pupil,null,500,null,'','registration');
 totals:=public.student_detail(pupil,chosen);
 if (totals->>'schoolFeeTotal')::numeric<>6500 or (totals->>'schoolFeePaid')::numeric<>6500
   or (totals->>'registrationPaid')::numeric<>1000 or (totals->>'generalPaymentDue')::numeric<>0
   or (totals->>'oldDebt')::numeric<>5000 then raise exception 'Selected payment touched old debt or mixed totals: %',totals; end if;
 perform public.record_payment(gen_random_uuid(),'parent',pupil,null,1000,null,'','old_debt');
 totals:=public.student_detail(pupil,chosen);
 if (totals->>'oldDebt')::numeric<>4000 or (totals->>'schoolFeePaid')::numeric<>6500 then raise exception 'Old debt payment touched school fees'; end if;
 perform public.reverse_receipt(receipt,'Test receipt reversal');
 totals:=public.student_detail(pupil,chosen);
 if (totals->>'registrationDue')::numeric<>500 or (totals->>'schoolFeePaid')::numeric<>6500 then raise exception 'Reversal mixed registration and school fees'; end if;
end $$;
select 'passed' as separate_registration_and_old_debt_checks;
rollback;
