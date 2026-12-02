begin;
do $$
declare active uuid; earlier uuid; actor uuid; pupil uuid:=gen_random_uuid(); summary jsonb; before_summary jsonb; receipt uuid; fixed jsonb;
begin
 select id into actor from public.profiles where role='admin' and is_active limit 1;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 update public.academic_periods set status='closed' where status='active';
 insert into public.academic_periods(session,term,status) values('2091/2092',2,'closed') returning id into earlier;
 insert into public.academic_periods(session,term,status) values('2091/2092',3,'active') returning id into active;
 update public.school_state set active_period_id=active where id;
 before_summary:=public.dashboard_summary(active);
 insert into public.students(id,admission_number,name,gender,age,class_id,community_id)
 values(pupil,'DASHTEST'||upper(replace(pupil::text,'-','')),'Dashboard separation test','Female',8,'basic-2','ikot-ebak');
 insert into public.student_enrollments(student_id,period_id,class_id,community_id,age,status)
 values(pupil,active,'basic-2','ikot-ebak',8,'active');
 insert into public.charges(student_id,period_id,payer_type,category,amount) values
 (pupil,active,'parent','tuition',6000),(pupil,active,'parent','report_card',1000),(pupil,active,'parent','registration',2000),
 (pupil,active,'parent','opening_debt',1500),(pupil,active,'parent','graduation',500),(pupil,earlier,'parent','tuition',3000);
 perform public.record_payment(gen_random_uuid(),'parent',pupil,null,2000,null,'','tuition');
 perform public.record_payment(gen_random_uuid(),'parent',pupil,null,500,null,'','report_card');
 receipt:=public.record_payment(gen_random_uuid(),'parent',pupil,null,1000,null,'','registration');
 perform public.record_payment(gen_random_uuid(),'parent',pupil,null,500,null,'','old_debt');
 perform public.record_payment(gen_random_uuid(),'parent',pupil,null,200,null,'','graduation');
 fixed:=public.correct_student_payment(gen_random_uuid(),public.record_payment(gen_random_uuid(),'parent',pupil,null,1000,null,'','tuition'),1000,300);
 summary:=public.dashboard_summary(active);
 if (summary->>'parent_charges')::numeric<>7000 or (summary->>'parent_collections')::numeric<>2800 or (summary->>'parent_outstanding')::numeric<>4200 then raise exception 'School fee bucket is incorrect: %',summary; end if;
 if (summary->>'registration_charges')::numeric<>2000 or (summary->>'registration_collections')::numeric<>1000 or (summary->>'registration_outstanding')::numeric<>1000 then raise exception 'Registration is mixed with school fees'; end if;
 if (summary->>'graduation_charges')::numeric<>500 or (summary->>'graduation_collections')::numeric<>200 or (summary->>'graduation_outstanding')::numeric<>300 then raise exception 'Graduation bucket is incorrect'; end if;
 if (summary->>'old_debt_collected')::numeric<>500 or (summary->>'old_debt')::numeric-(before_summary->>'old_debt')::numeric<>4000 then raise exception 'Old debt includes current fees'; end if;
 if (summary->>'all_collections')::numeric<>4500 or (summary->>'total_outstanding')::numeric-(before_summary->>'total_outstanding')::numeric<>9500 then raise exception 'Totals do not reconcile'; end if;
 if ((public.old_debt_report(active)->'summary')->>'collectedThisPeriod')::numeric<>500 then raise exception 'Old debt report collections disagree with dashboard'; end if;
 perform public.reverse_receipt(receipt,'Dashboard registration reversal test');
 summary:=public.dashboard_summary(active);
 if (summary->>'registration_collections')::numeric<>0 or (summary->>'registration_outstanding')::numeric<>2000 or (summary->>'parent_collections')::numeric<>2800 then raise exception 'Reversal mixed registration with school fees'; end if;
end $$;
select 'passed' as dashboard_separation_checks;
rollback;
