-- Secretary student workflow: atomic admissions, Jean review and exact-period registers.

create or replace function public.save_student(p_id uuid,p_record jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare active uuid; result uuid; before_row public.students; e public.student_enrollments; billed boolean;
begin
 perform app_private.require_staff(); select active_period_id into active from public.school_state where id for update;
 if exists(select 1 from jsonb_object_keys(p_record) k where k not in ('admission_number','name','gender','age','class_id','community_id','guardian_id','status','comment','registered_before','repeating','jean','parent_override','override_reason')) then raise exception 'Unknown or protected field'; end if;
 if app_private.role()<>'admin' and p_record ?| array['parent_override','override_reason'] then raise exception 'Only admin may change individual fee overrides' using errcode='42501'; end if;
 select * into before_row from public.students where id=p_id;
 if p_id is not null and not found then raise exception 'Student not found'; end if;
 select * into e from public.student_enrollments where student_id=p_id and period_id=active;
 if p_id is not null and (p_record ? 'admission_number' and p_record->>'admission_number'<>before_row.admission_number) then raise exception 'Admission identifier is permanent'; end if;
 billed:=exists(select 1 from public.billing_snapshots where student_id=p_id and period_id=active);
 if p_record ? 'parent_override' and (p_record->>'parent_override')::numeric<>round((p_record->>'parent_override')::numeric,2) then raise exception 'Use exact kobo amounts for overrides'; end if;
 if billed and p_record ?| array['registered_before','repeating','jean','parent_override','override_reason'] then raise exception 'Billed eligibility is frozen; use audited charge corrections'; end if;
 insert into public.students(id,admission_number,name,gender,age,class_id,community_id,guardian_id,status,registered_before,comment)
 values(coalesce(p_id,gen_random_uuid()),coalesce(p_record->>'admission_number',before_row.admission_number),coalesce(p_record->>'name',before_row.name),coalesce(p_record->>'gender',before_row.gender),
 coalesce((p_record->>'age')::int,before_row.age),coalesce(p_record->>'class_id',before_row.class_id),coalesce(p_record->>'community_id',before_row.community_id),
 case when p_record ? 'guardian_id' then (p_record->>'guardian_id')::uuid else before_row.guardian_id end,
 coalesce(p_record->>'status',before_row.status,'active'),coalesce((p_record->>'registered_before')::boolean,before_row.registered_before,false),coalesce(p_record->>'comment',before_row.comment,''))
 on conflict(id) do update set name=excluded.name,gender=excluded.gender,age=excluded.age,class_id=excluded.class_id,community_id=excluded.community_id,guardian_id=excluded.guardian_id,status=excluded.status,registered_before=excluded.registered_before,comment=excluded.comment,updated_at=now() returning id into result;
 -- Enrollment is operational history; billing snapshots remain immutable when demographics change.
 insert into public.student_enrollments(student_id,period_id,class_id,community_id,age,status,repeating,jean,parent_override,override_reason)
 select result,active,s.class_id,s.community_id,s.age,s.status,coalesce((p_record->>'repeating')::boolean,e.repeating,false),coalesce((p_record->>'jean')::boolean,e.jean,false),
 case when p_record ? 'parent_override' then (p_record->>'parent_override')::numeric else e.parent_override end,coalesce(p_record->>'override_reason',e.override_reason)
 from public.students s where id=result
 on conflict(student_id,period_id) do update set class_id=excluded.class_id,community_id=excluded.community_id,age=excluded.age,status=excluded.status,repeating=excluded.repeating,jean=excluded.jean,parent_override=excluded.parent_override,override_reason=excluded.override_reason;
 if not billed then
   perform app_private.split_tuition(f.tuition,f.parent_contribution,p.model,c.sponsorship_eligible and not en.repeating,en.jean,
     coalesce((select jsonb_object_agg(sponsor_id,weight) from public.community_sponsor_rates where period_id=active and community_id=en.community_id),'{}'),en.parent_override)
   from public.student_enrollments en join public.classes c on c.id=en.class_id join public.class_fee_rates f on f.class_id=en.class_id and f.period_id=en.period_id join public.academic_periods p on p.id=en.period_id
   where en.student_id=result and en.period_id=active and en.status='active';
 end if;
 if (select approved_at is not null from public.academic_periods where id=active) then perform app_private.bill_student(result,active); end if;
 perform app_private.audit('save_student',result::text,to_jsonb(before_row),p_record,p_record->>'override_reason'); perform app_private.bump(); return result;
end $$;

create or replace function app_private.register_rows(p_period uuid) returns table(
 id uuid,"admissionNumber" text,name text,gender text,age integer,"classId" text,"className" text,community text,status text,"left" boolean,
 comment text,guardian text,"guardianPhones" text[],"registrationPaid" numeric,"feePaid" numeric,"registrationDue" numeric,"oldDebt" numeric,"parentDue" numeric,"sponsorDue" numeric)
language sql stable security definer set search_path='' as $$
 with chosen as (select period_order from public.academic_periods where id=p_period), enrolled as (
 select e.* from public.student_enrollments e where e.period_id=p_period
 ), money as (
 select c.student_id,
 coalesce(sum(c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0)-app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and c.category='registration'),0) reg_paid,
 coalesce(sum(c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0)-app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and c.category in ('tuition','graduation') and c.period_id=p_period),0) fee_paid,
 coalesce(sum(app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and c.category='registration'),0) reg_due,
 coalesce(sum(app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and p.period_order<chosen.period_order),0) old_debt,
 coalesce(sum(app_private.balance(c.id,chosen.period_order)),0) parent_due
 from public.charges c join public.academic_periods p on p.id=c.period_id,chosen where c.payer_type='parent' and p.period_order<=chosen.period_order group by c.student_id
 ) select s.id,s.admission_number,s.name,s.gender,e.age,e.class_id,c.name,m.name,e.status,e.status='left',s.comment,g.name,coalesce(g.phone_numbers,'{}'),
 coalesce(f.reg_paid,0),coalesce(f.fee_paid,0),coalesce(f.reg_due,0),coalesce(f.old_debt,0),coalesce(f.parent_due,0),0::numeric
 from enrolled e join public.students s on s.id=e.student_id join public.classes c on c.id=e.class_id join public.communities m on m.id=e.community_id
 left join public.guardians g on g.id=s.guardian_id left join money f on f.student_id=s.id
$$;

create sequence if not exists public.student_admission_seq;
do $$
declare highest bigint;
begin
 select max(substring(admission_number from 6)::bigint) into highest from public.students where admission_number ~ '^WES[0-9]{5,}$';
 perform setval('public.student_admission_seq',greatest(coalesce(highest,1),1),highest is not null);
end $$;
revoke all on sequence public.student_admission_seq from public,anon,authenticated;
grant all on sequence public.student_admission_seq to service_role;

create or replace function public.save_student_auto(p_record jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare school_year text; admission text; result uuid;
begin
 perform app_private.require_staff();
 if p_record ? 'admission_number' then raise exception 'Admission number is generated automatically'; end if;
 select right(left(p.session,4),2) into school_year from public.academic_periods p join public.school_state s on s.active_period_id=p.id;
 admission:='WES'||school_year||lpad(nextval('public.student_admission_seq')::text,3,'0');
 result:=public.save_student(null,p_record||jsonb_build_object('admission_number',admission));
 return result;
end $$;
revoke all on function public.save_student_auto(jsonb) from public,anon,authenticated;
grant execute on function public.save_student_auto(jsonb) to authenticated;
