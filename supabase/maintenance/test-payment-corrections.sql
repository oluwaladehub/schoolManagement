begin;
do $$
declare active uuid; pupil uuid:=gen_random_uuid(); actor uuid; secretary uuid;
 receipt uuid; replacement uuid; result jsonb; totals jsonb; test_request_id uuid:=gen_random_uuid(); undo_id uuid:=gen_random_uuid(); other_receipt uuid;
begin
 select id into actor from public.profiles where role='admin' and is_active limit 1;
 if actor is null then raise exception 'No active administrator available'; end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 insert into public.academic_periods(session,term,status) values('2096/2097',1,'draft') returning id into active;
 update public.school_state set active_period_id=active where id;
 insert into public.students(id,admission_number,name,gender,age,class_id,community_id)
 values(pupil,'CORTEST'||upper(replace(pupil::text,'-','')),'Payment correction test','Female',8,'basic-2','ikot-ebak');
 insert into public.student_enrollments(student_id,period_id,class_id,community_id,age,status)
 values(pupil,active,'basic-2','ikot-ebak',8,'active');
 insert into public.charges(student_id,period_id,payer_type,category,amount) values
 (pupil,active,'parent','tuition',6500),(pupil,active,'parent','report_card',500),(pupil,active,'parent','registration',1000);
 receipt:=public.record_payment(gen_random_uuid(),'parent',pupil,null,6500,null,'','tuition');
 totals:=public.student_detail(pupil,active);
 if (totals->>'tuitionDue')::numeric<>0 then raise exception 'Fixture did not clear tuition'; end if;
 result:=public.correct_student_payment(test_request_id,receipt,6500,2000);
 replacement:=(result->>'replacement_receipt_id')::uuid;
 totals:=public.student_detail(pupil,active);
 if (totals->>'tuitionDue')::numeric<>4500 or (totals->>'schoolFeePaid')::numeric<>2000
   or (totals->>'registrationDue')::numeric<>1000 or (totals->>'reportCardCurrentDue')::numeric<>500 then
   raise exception 'Partial correction did not restore the correct balances';
 end if;
 if public.correct_student_payment(test_request_id,receipt,6500,2000)<>result then raise exception 'Correction retry was not idempotent'; end if;
 if (select count(*) from public.receipts where student_id=pupil)<>2 then raise exception 'Correction retry duplicated a receipt'; end if;
 begin
   perform public.correct_student_payment(gen_random_uuid(),receipt,6500,1000);
   raise exception 'TEST: stale receipt edit accepted';
 exception when raise_exception then
   if SQLERRM not like 'This payment has changed%' then raise; end if;
 end;
 perform public.correct_student_payment(undo_id,replacement,2000,0);
 totals:=public.student_detail(pupil,active);
 if (totals->>'tuitionDue')::numeric<>6500 or (totals->>'schoolFeePaid')::numeric<>0 then raise exception 'Undo did not restore tuition'; end if;
 other_receipt:=public.record_payment(gen_random_uuid(),'parent',pupil,null,1000,null,'','tuition');
 select id into secretary from public.profiles where role='secretary' and is_active limit 1;
 if secretary is not null then
   perform set_config('request.jwt.claim.sub',secretary::text,true);
   begin
     perform public.correct_student_payment(gen_random_uuid(),other_receipt,1000,500);
     raise exception 'TEST: secretary edited another actor''s receipt';
   exception when insufficient_privilege then null;
   end;
   receipt:=public.record_payment(gen_random_uuid(),'parent',pupil,null,500,null,'','report_card');
   perform public.correct_student_payment(gen_random_uuid(),receipt,500,200);
   totals:=public.student_detail(pupil,active);
   if (totals->>'reportCardCurrentDue')::numeric<>300 then raise exception 'Secretary own-payment correction failed'; end if;
 end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform public.delete_student(pupil);
 if exists(select 1 from public.payment_corrections c where c.request_id in (test_request_id,undo_id)) then raise exception 'Permanent student deletion left correction records'; end if;
end $$;
select 'passed' as payment_correction_checks;
rollback;
