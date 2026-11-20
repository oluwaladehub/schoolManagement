-- Run after applying the report card migration. All fixtures roll back.
begin;

do $$
declare first_term uuid; next_term uuid; new_student uuid:=gen_random_uuid(); existing_student uuid:=gen_random_uuid();
 left_student uuid:=gen_random_uuid(); admin_id uuid; preview jsonb; rates jsonb; total numeric;
begin
 select id into admin_id from public.profiles where role='admin' and is_active limit 1;
 if admin_id is null then raise exception 'Test requires existing admin'; end if;
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 insert into public.academic_periods(session,term,status) values('2098/2099',1,'draft') returning id into first_term;
 insert into public.academic_periods(session,term,status,report_card_amount,approved_at) values('2098/2099',2,'draft',700,now()) returning id into next_term;
 select jsonb_agg(jsonb_build_object('class_id',id,'tuition',10000,'parent_contribution',5000,'graduation',0)) into rates from public.classes;
 perform public.save_fee_configuration(first_term,1,'B',1000,rates,'[]'::jsonb,500);
 if (select report_card_amount from public.academic_periods where id=first_term)<>500 then raise exception 'Report card amount not saved'; end if;
 -- Older clients omitting the new argument must preserve the configured amount.
 perform public.save_fee_configuration(first_term,2,'B',1000,rates,'[]'::jsonb);
 if (select report_card_amount from public.academic_periods where id=first_term)<>500 then raise exception 'Legacy save erased report card amount'; end if;
 update public.academic_periods set approved_at=now() where id=first_term;
 insert into public.class_fee_rates select next_term,id,10000,5000,0 from public.classes;
 insert into public.students(id,admission_number,name,gender,age,class_id,community_id,registered_before,registration_due_marked,report_card_due_marked)
 values(new_student,'RCTEST'||upper(replace(new_student::text,'-','')),'Report card test new','Female',8,'basic-2','ikot-ebak',false,true,true),
 (existing_student,'RCTEST'||upper(replace(existing_student::text,'-','')),'Report card test returning','Male',8,'basic-2','ikot-ebak',true,false,false),
 (left_student,'RCTEST'||upper(replace(left_student::text,'-','')),'Report card test left','Female',8,'basic-2','ikot-ebak',false,true,true);
 insert into public.student_enrollments(student_id,period_id,class_id,community_id,age,status)
 values(new_student,first_term,'basic-2','ikot-ebak',8,'active'),(existing_student,first_term,'basic-2','ikot-ebak',8,'active'),(left_student,first_term,'basic-2','ikot-ebak',8,'left');
 preview:=public.billing_preview(first_term);
 if (preview->>'parent_charges')::numeric<>21500 then raise exception 'Preview mismatch: %',preview; end if;
 perform app_private.bill_student(new_student,first_term);
 perform app_private.bill_student(new_student,first_term);
 perform app_private.bill_student(existing_student,first_term);
 perform app_private.bill_student(left_student,first_term);
 if (select count(*) from public.charges where student_id=new_student and category='report_card')<>1 then raise exception 'New student not charged exactly once'; end if;
 if exists(select 1 from public.charges where student_id=existing_student and category='report_card') then raise exception 'Returning student charged'; end if;
 if exists(select 1 from public.charges where student_id=left_student) then raise exception 'Left student charged'; end if;
 perform public.record_payment(gen_random_uuid(),'parent',new_student,null,200,current_date,'Report card test payment','report_card');
 if (select sum(a.amount) from public.payment_allocations a join public.charges c on c.id=a.charge_id where c.student_id=new_student and c.category='report_card')<>200 then raise exception 'Report card payment allocation failed'; end if;
 if exists(select 1 from public.payment_allocations a join public.charges c on c.id=a.charge_id where c.student_id=new_student and c.category<>'report_card') then raise exception 'Report card payment went to another fee'; end if;
 -- The checkbox is independent of registration and can be selected after billing.
 update public.school_state set active_period_id=first_term where id;
 perform public.save_student(existing_student,jsonb_build_object('report_card_due',true));
 if not exists(select 1 from public.charges where student_id=existing_student and category='report_card' and amount=500) then raise exception 'Separate checkbox did not add report card charge'; end if;
 perform public.save_student(existing_student,jsonb_build_object('report_card_due',false));
 if exists(select 1 from public.charges where student_id=existing_student and category='report_card') then raise exception 'Unchecking unpaid report card fee failed'; end if;
 begin
   perform public.save_student(new_student,jsonb_build_object('report_card_due',false));
   raise exception 'TEST: paid report card removal was allowed';
 exception when raise_exception then
   if SQLERRM not like 'A paid or adjusted report card fee%' then raise; end if;
 end;
 select sum(amount) into total from public.charges where student_id=new_student;
 if total<>11500 then raise exception 'New student total mismatch: %',total; end if;
 insert into public.student_enrollments(student_id,period_id,class_id,community_id,age,status)
 values(new_student,next_term,'basic-2','ikot-ebak',8,'active');
 if app_private.report_card_due(new_student,next_term)<>0 then raise exception 'Report card repeated next term'; end if;
 perform app_private.bill_student(new_student,next_term);
 if exists(select 1 from public.charges where student_id=new_student and period_id=next_term and category='report_card') then raise exception 'Returning enrolment charged again'; end if;
end $$;
select 'passed' as report_card_regression_checks;
rollback;
