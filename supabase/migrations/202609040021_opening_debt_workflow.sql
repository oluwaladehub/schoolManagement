-- Imported balances from the previous system are normal ledger debt, but they
-- remain separate from the new session's tuition and registration fees.

create or replace function public.save_student_auto_with_opening_debt(
  p_record jsonb,
  p_opening_debt numeric default 0
) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_student uuid; active uuid; snapshot uuid;
begin
  perform app_private.require_staff();
  if p_opening_debt is null or p_opening_debt < 0 or p_opening_debt <> round(p_opening_debt,2) then
    raise exception 'Old debt must be zero or a positive amount using exact kobo';
  end if;
  v_student:=public.save_student_auto(p_record);
  if p_opening_debt>0 then
    select active_period_id into active from public.school_state where id;
    select b.id into snapshot from public.billing_snapshots b where b.student_id=v_student and b.period_id=active;
    if snapshot is null then raise exception 'Student billing was not created'; end if;
    insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount)
    values(v_student,active,snapshot,'parent','opening_debt',p_opening_debt);
    perform app_private.audit('opening_debt',v_student::text,null,
      jsonb_build_object('amount',p_opening_debt,'period',active),'Imported from the previous school records');
    perform app_private.bump();
  end if;
  return v_student;
end $$;

revoke all on function public.save_student_auto_with_opening_debt(jsonb,numeric) from public,anon,authenticated;
grant execute on function public.save_student_auto_with_opening_debt(jsonb,numeric) to authenticated;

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
 coalesce(sum(app_private.balance(c.id,chosen.period_order)) filter(where c.payer_type='parent' and (p.period_order<chosen.period_order or c.category='opening_debt')),0) old_debt,
 coalesce(sum(app_private.balance(c.id,chosen.period_order)),0) parent_due
 from public.charges c join public.academic_periods p on p.id=c.period_id,chosen where c.payer_type='parent' and p.period_order<=chosen.period_order group by c.student_id
 ) select s.id,s.admission_number,s.name,s.gender,e.age,e.class_id,c.name,m.name,e.status,e.status='left',s.comment,g.name,coalesce(g.phone_numbers,'{}'),
 coalesce(f.reg_paid,0),coalesce(f.fee_paid,0),coalesce(f.reg_due,0),coalesce(f.old_debt,0),coalesce(f.parent_due,0),0::numeric
 from enrolled e join public.students s on s.id=e.student_id join public.classes c on c.id=e.class_id join public.communities m on m.id=e.community_id
 left join public.guardians g on g.id=s.guardian_id left join money f on f.student_id=s.id
$$;

create or replace function public.dashboard_summary(p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; collections numeric;
begin
 perform app_private.require_staff();
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Choose an opened academic period'; end if;
 select coalesce(sum(amount),0) into collections from public.receipts where posting_period_id=p_period and payer_type='parent';
 select collections-coalesce(sum(r.amount),0) into collections from public.receipt_reversals v join public.receipts r on r.id=v.receipt_id where v.posting_period_id=p_period and r.payer_type='parent';
 select jsonb_build_object('active_students',count(*) filter(where status='active'),'left_students',count(*) filter(where status='left'),
 'owing_students',count(*) filter(where "parentDue">0),'parent_outstanding',coalesce(sum("parentDue"),0),'old_debt',coalesce(sum("oldDebt"),0),
 'parent_collections',collections,'teachers',(select count(*) from public.teachers where is_active and is_teaching_staff),
 'parent_charges',(select coalesce(sum(c.amount+coalesce((select sum(delta) from public.charge_adjustments where charge_id=c.id),0)),0) from public.charges c where period_id=p_period and payer_type='parent' and category<>'opening_debt'))
 into result from app_private.register_rows(p_period);
 return result;
end $$;

create or replace function public.student_portal() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare student_row public.students; chosen public.academic_periods; enrollment public.student_enrollments; guardian_row public.guardians; result jsonb;
begin
 if app_private.role()<>'student' then raise exception 'This workspace requires an active student account' using errcode='42501'; end if;
 if not exists(select 1 from public.profiles where id=auth.uid() and role='student' and is_active) then raise exception 'This student account is inactive' using errcode='42501'; end if;
 select * into student_row from public.students where profile_id=auth.uid();
 if not found then raise exception 'No student record is linked to this login' using errcode='42501'; end if;
 select p.* into chosen from public.academic_periods p join public.school_state s on s.active_period_id=p.id;
 select * into enrollment from public.student_enrollments where student_id=student_row.id and period_id=chosen.id;
 if student_row.guardian_id is not null then select * into guardian_row from public.guardians where id=student_row.guardian_id; end if;
 with current_charges as (
   select c.id,c.category,c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0) expected,app_private.balance(c.id,chosen.period_order) outstanding
   from public.charges c where c.student_id=student_row.id and c.payer_type='parent' and c.period_id=chosen.id and c.category<>'opening_debt'
 ), fee_summary as (
   select coalesce(sum(expected),0) expected,coalesce(sum(expected-outstanding),0) paid,coalesce(sum(outstanding),0) outstanding,
     coalesce(sum(expected) filter(where category='tuition'),0) tuition,coalesce(sum(expected) filter(where category='registration'),0) registration,coalesce(sum(expected) filter(where category='graduation'),0) graduation from current_charges
 ), previous_debt as (
   select coalesce(sum(app_private.balance(c.id,chosen.period_order)),0) amount from public.charges c join public.academic_periods p on p.id=c.period_id
   where c.student_id=student_row.id and c.payer_type='parent' and (p.period_order<chosen.period_order or c.category='opening_debt')
 ), scores as (
   select r.id,r.subject_id,s.name subject,r.ca_score,r.exam_score,r.total,r.updated_at from public.results r join public.subjects s on s.id=r.subject_id
   where r.student_id=student_row.id and r.period_id=chosen.id and r.published
 ), payment_rows as (
   select r.id,r.received_on date,r.memo,coalesce(sum(a.amount),0) amount,string_agg(distinct c.category,', ' order by c.category) category,bool_or(v.receipt_id is not null) reversed
   from public.receipts r join public.payment_allocations a on a.receipt_id=r.id join public.charges c on c.id=a.charge_id left join public.receipt_reversals v on v.receipt_id=r.id
   where r.student_id=student_row.id and r.posting_period_id=chosen.id group by r.id,r.received_on,r.memo order by r.received_on desc,r.id desc
 ), class_subjects as (
   select s.id,s.name from public.subjects s where enrollment.class_id is not null and s.class_id=enrollment.class_id and app_private.subject_in_period(s.id,chosen.id)
 )
 select jsonb_build_object(
   'school',coalesce((select to_jsonb(settings) from public.school_settings settings where id),jsonb_build_object('school_name','Wesley Nursery & Primary School')),
   'period',to_jsonb(chosen),
   'student',jsonb_build_object('id',student_row.id,'admissionNumber',student_row.admission_number,'name',student_row.name,'gender',student_row.gender,'age',coalesce(enrollment.age,student_row.age),'status',coalesce(enrollment.status,student_row.status),'classId',coalesce(enrollment.class_id,student_row.class_id),'className',coalesce((select name from public.classes where id=coalesce(enrollment.class_id,student_row.class_id)),'Not assigned'),'community',coalesce((select name from public.communities where id=coalesce(enrollment.community_id,student_row.community_id)),'Not recorded'),'comment',student_row.comment,'photoPath',student_row.photo_path),
   'guardian',case when guardian_row.id is null then null else jsonb_build_object('name',guardian_row.name,'phones',guardian_row.phone_numbers,'email',guardian_row.email) end,
   'fees',(select to_jsonb(f)||jsonb_build_object('previousDebt',(select amount from previous_debt)) from fee_summary f),
   'subjects',coalesce((select jsonb_agg(cs order by cs.name) from class_subjects cs),'[]'::jsonb),
   'results',coalesce((select jsonb_agg(sc order by sc.subject) from scores sc),'[]'::jsonb),
   'payments',coalesce((select jsonb_agg(pr order by pr.date desc,pr.id desc) from payment_rows pr),'[]'::jsonb)
 ) into result;
 return result;
end $$;

select app_private.bump();
