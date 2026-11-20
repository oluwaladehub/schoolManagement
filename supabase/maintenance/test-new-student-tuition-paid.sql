begin;
do $$
declare active uuid; actor uuid; student uuid; unpaid_student uuid; zero_student uuid; request_key uuid:=gen_random_uuid(); data jsonb; totals jsonb; count_before bigint;
begin
 select id into actor from public.profiles where role in ('admin','secretary') and is_active order by case role when 'secretary' then 0 else 1 end limit 1;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 insert into public.academic_periods(session,term,status,approved_at,registration_amount,report_card_amount)
 values('2094/2095',1,'draft',now(),2000,1000) returning id into active;
 update public.school_state set active_period_id=active where id;
 insert into public.class_fee_rates(period_id,class_id,tuition,parent_contribution,graduation)
 values(active,'pre-nursery',7950,7950,0),(active,'nursery-2',10945,6550,0);
 data:=jsonb_build_object('name','Admission paid checkbox test','gender','Female','age',3,'class_id','pre-nursery','community_id','ikot-ebak','registration_due',true,'report_card_due',true);
 student:=public.save_student_auto_with_opening_debt(data,1500,true,request_key);
 totals:=public.student_detail(student,active);
 if (totals->>'tuitionDue')::numeric<>0 or (totals->>'schoolFeePaid')::numeric<>7950
   or (totals->>'registrationDue')::numeric<>2000 or (totals->>'reportCardCurrentDue')::numeric<>1000
   or (totals->>'oldDebt')::numeric<>1500 then raise exception 'Checkbox did not clear only tuition: %',totals; end if;
 if (select count(*) from public.receipts where student_id=student)<>1 then raise exception 'Incorrect tuition receipt count'; end if;
 if public.save_student_auto_with_opening_debt(data,1500,true,request_key)<>student then raise exception 'Retry created a different student'; end if;
 if (select count(*) from public.receipts where student_id=student)<>1 then raise exception 'Retry duplicated tuition payment'; end if;
 unpaid_student:=public.save_student_auto_with_opening_debt(data||jsonb_build_object('name','Admission unchecked test'),0);
 if (public.student_detail(unpaid_student,active)->>'tuitionDue')::numeric<>7950
   or exists(select 1 from public.receipts where student_id=unpaid_student) then raise exception 'Unticked checkbox changed existing behavior'; end if;
 zero_student:=public.save_student_auto_with_opening_debt(jsonb_build_object('name','Admission Jean test','gender','Female','age',5,'class_id','nursery-2','community_id','ikot-ebak','jean',true),0,true,gen_random_uuid());
 if exists(select 1 from public.receipts where student_id=zero_student) then raise exception 'Zero tuition created a cash receipt'; end if;
 update public.academic_periods set approved_at=null where id=active;
 select count(*) into count_before from public.students;
 begin
   perform public.save_student_auto_with_opening_debt(data,0,true,gen_random_uuid());
   raise exception 'TEST: accepted fully paid checkbox without approved billing';
 exception when raise_exception then
   if SQLERRM not like 'Approve the fee schedule%' then raise; end if;
 end;
 if (select count(*) from public.students)<>count_before then raise exception 'Failed payment left an orphan admission'; end if;
end $$;
select 'passed' as new_student_tuition_paid_checks;
rollback;
