begin;
do $$
declare active uuid; actor uuid; pupil uuid; second uuid; data jsonb; totals jsonb;
begin
 select id into actor from public.profiles where role='admin' and is_active limit 1;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 insert into public.academic_periods(session,term,status,approved_at) values('2092/2093',1,'draft',now()) returning id into active;
 update public.school_state set active_period_id=active where id;
 insert into public.class_fee_rates(period_id,class_id,tuition,parent_contribution,graduation) values(active,'pre-nursery',7950,7950,0);
 data:=jsonb_build_object('name','Opening debt edit test','gender','Female','age',3,'class_id','pre-nursery','community_id','ikot-ebak');
 pupil:=public.save_student_auto_with_opening_debt(data,1000);
 perform public.save_student_with_opening_debt(pupil,'{}',2500,1000);
 totals:=public.student_detail(pupil,active);
 if (totals->>'openingDebtAmount')::numeric<>2500 or (totals->>'oldDebt')::numeric<>2500 then raise exception 'Increasing old debt failed'; end if;
 perform public.record_payment(gen_random_uuid(),'parent',pupil,null,500,null,'','old_debt');
 perform public.save_student_with_opening_debt(pupil,'{}',800,2500);
 totals:=public.student_detail(pupil,active);
 if (totals->>'openingDebtAmount')::numeric<>800 or (totals->>'openingDebtPaid')::numeric<>500 or (totals->>'oldDebt')::numeric<>300
   or (totals->>'tuitionDue')::numeric<>7950 then raise exception 'Old debt adjustment lost a payment or affected tuition'; end if;
 begin
   perform public.save_student_with_opening_debt(pupil,jsonb_build_object('name','Must not save invalid debt edit'),400,800);
   raise exception 'TEST: debt reduced below payments';
 exception when raise_exception then
   if SQLERRM not like 'Old debt cannot be below the amount already paid%' then raise; end if;
 end;
 if (select name from public.students where id=pupil)<>'Opening debt edit test' then raise exception 'Failed correction saved profile changes'; end if;
 begin
   perform public.save_student_with_opening_debt(pupil,'{}',900,2500);
   raise exception 'TEST: accepted stale debt amount';
 exception when raise_exception then
   if SQLERRM not like 'The old-debt amount changed%' then raise; end if;
 end;
 second:=public.save_student_auto_with_opening_debt(data||jsonb_build_object('name','Opening debt added later'),0);
 perform public.save_student_with_opening_debt(second,'{}',1200,0);
 if (public.student_detail(second,active)->>'oldDebt')::numeric<>1200 then raise exception 'Adding debt to existing record failed'; end if;
end $$;
select 'passed' as old_debt_edit_checks;
rollback;
