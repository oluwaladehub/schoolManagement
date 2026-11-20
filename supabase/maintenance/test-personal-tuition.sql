begin;
do $$
declare active uuid; next_period uuid; actor uuid; pupil uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); unbilled uuid:=gen_random_uuid();
 receipt uuid; replacement uuid; result jsonb; totals jsonb; projection public.student_enrollments;
begin
 select id into actor from public.profiles where role='admin' and is_active limit 1;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 insert into public.academic_periods(session,term,status,approved_at,registration_amount) values('2095/2096',1,'draft',now(),2000) returning id into active;
 insert into public.academic_periods(session,term,status) values('2095/2096',2,'draft') returning id into next_period;
 update public.school_state set active_period_id=active where id;
 insert into public.class_fee_rates(period_id,class_id,tuition,parent_contribution,graduation) values(active,'pre-nursery',7950,7950,0);
 insert into public.students(id,admission_number,name,gender,age,class_id,community_id,registered_before)
 select id,'OVRTEST'||upper(replace(id::text,'-','')),'Personal tuition test','Female',3,'pre-nursery','ikot-ebak',true
 from (values(pupil),(other),(unbilled)) ids(id);
 insert into public.student_enrollments(student_id,period_id,class_id,community_id,age,status)
 select id,active,'pre-nursery','ikot-ebak',3,'active' from (values(pupil),(other),(unbilled)) ids(id);
 perform app_private.bill_student(pupil,active);
 perform app_private.bill_student(other,active);
 insert into public.charges(student_id,period_id,payer_type,category,amount) values(pupil,active,'parent','registration',2000),(pupil,active,'parent','report_card',1000);
 perform public.set_student_tuition_override(pupil,active,1,10000);
 totals:=public.student_detail(pupil,active);
 if (totals->>'tuitionDue')::numeric<>10000 or (totals->>'registrationDue')::numeric<>2000 or (totals->>'reportCardCurrentDue')::numeric<>1000 then raise exception 'Personal override affected other fee categories'; end if;
 if (public.student_detail(other,active)->>'tuitionDue')::numeric<>7950 or (select tuition from public.class_fee_rates where period_id=active and class_id='pre-nursery')<>7950 then raise exception 'Override changed another pupil or the class schedule'; end if;
 receipt:=public.record_payment(gen_random_uuid(),'parent',pupil,null,10000,null,'','tuition');
 if (public.student_detail(pupil,active)->>'tuitionDue')::numeric<>0 then raise exception 'Higher tuition payment was rejected or misallocated'; end if;
 begin
   perform public.set_student_tuition_override(pupil,active,2,null);
   raise exception 'TEST: restored fee below amount already paid';
 exception when raise_exception then
   if SQLERRM not like 'This amount is below tuition already paid%' then raise; end if;
 end;
 result:=public.correct_student_payment(gen_random_uuid(),receipt,10000,7000);
 replacement:=(result->>'replacement_receipt_id')::uuid;
 perform public.set_student_tuition_override(pupil,active,2,null);
 if (public.student_detail(pupil,active)->>'tuitionDue')::numeric<>950 then raise exception 'Restoring standard tuition failed'; end if;
 begin
   perform public.set_student_tuition_override(pupil,active,1,9000);
   raise exception 'TEST: accepted stale override version';
 exception when raise_exception then
   if SQLERRM not like 'The personal tuition setting changed%' then raise; end if;
 end;
 perform public.set_student_tuition_override(pupil,active,3,9000);
 perform public.save_student(pupil,jsonb_build_object('comment','Metadata edit preserves personal tuition'));
 if (public.student_tuition_setting(pupil,active)->>'override')::numeric<>9000 then raise exception 'Editing a student erased override'; end if;
 select * into projection from app_private.project_enrollments(next_period,'{}') where student_id=pupil;
 if projection.tuition_override is not null then raise exception 'Override carried into another term'; end if;
 perform public.set_student_tuition_override(unbilled,active,1,9200);
 if (public.billing_preview(active)->>'parent_charges')::numeric<>9200 then raise exception 'Billing preview ignored override'; end if;
 perform app_private.bill_student(unbilled,active);
 if (public.student_detail(unbilled,active)->>'tuitionDue')::numeric<>9200 then raise exception 'Initial billing ignored override'; end if;
end $$;
select 'passed' as personal_tuition_override_checks;
rollback;
