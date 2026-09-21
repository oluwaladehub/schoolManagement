-- Read-only student and parent workspace scoped to the authenticated pupil.
create or replace function public.student_portal() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 student_row public.students;
 chosen public.academic_periods;
 enrollment public.student_enrollments;
 guardian_row public.guardians;
 result jsonb;
begin
 if app_private.role()<>'student' then raise exception 'This workspace requires an active student account' using errcode='42501'; end if;
 if not exists(select 1 from public.profiles where id=auth.uid() and role='student' and is_active) then raise exception 'This student account is inactive' using errcode='42501'; end if;
 select * into student_row from public.students where profile_id=auth.uid();
 if not found then raise exception 'No student record is linked to this login' using errcode='42501'; end if;
 select p.* into chosen from public.academic_periods p join public.school_state s on s.active_period_id=p.id;
 select * into enrollment from public.student_enrollments where student_id=student_row.id and period_id=chosen.id;
 if student_row.guardian_id is not null then select * into guardian_row from public.guardians where id=student_row.guardian_id; end if;

 with current_charges as (
   select c.id,c.category,c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0) expected,
     app_private.balance(c.id,chosen.period_order) outstanding
   from public.charges c where c.student_id=student_row.id and c.payer_type='parent' and c.period_id=chosen.id
 ), fee_summary as (
   select coalesce(sum(expected),0) expected,coalesce(sum(expected-outstanding),0) paid,coalesce(sum(outstanding),0) outstanding,
     coalesce(sum(expected) filter(where category='tuition'),0) tuition,
     coalesce(sum(expected) filter(where category='registration'),0) registration,
     coalesce(sum(expected) filter(where category='graduation'),0) graduation
   from current_charges
 ), previous_debt as (
   select coalesce(sum(app_private.balance(c.id,chosen.period_order)),0) amount
   from public.charges c join public.academic_periods p on p.id=c.period_id
   where c.student_id=student_row.id and c.payer_type='parent' and p.period_order<chosen.period_order
 ), scores as (
   select r.id,r.subject_id,s.name subject,r.ca_score,r.exam_score,r.total,r.updated_at
   from public.results r join public.subjects s on s.id=r.subject_id
   where r.student_id=student_row.id and r.period_id=chosen.id and r.published
 ), payment_rows as (
   select r.id,r.received_on date,r.memo,coalesce(sum(a.amount),0) amount,
     string_agg(distinct c.category,', ' order by c.category) category,
     bool_or(v.receipt_id is not null) reversed
   from public.receipts r join public.payment_allocations a on a.receipt_id=r.id join public.charges c on c.id=a.charge_id
   left join public.receipt_reversals v on v.receipt_id=r.id
   where r.student_id=student_row.id and c.period_id=chosen.id
   group by r.id,r.received_on,r.memo
   order by r.received_on desc,r.id desc
 ), class_subjects as (
   select s.id,s.name from public.subjects s
   where enrollment.class_id is not null and s.class_id=enrollment.class_id and app_private.subject_in_period(s.id,chosen.id)
 )
 select jsonb_build_object(
   'school',coalesce((select to_jsonb(settings) from public.school_settings settings where id),jsonb_build_object('school_name','Wesley Nursery & Primary School')),
   'period',to_jsonb(chosen),
   'student',jsonb_build_object('id',student_row.id,'admissionNumber',student_row.admission_number,'name',student_row.name,
     'gender',student_row.gender,'age',coalesce(enrollment.age,student_row.age),'status',coalesce(enrollment.status,student_row.status),
     'classId',coalesce(enrollment.class_id,student_row.class_id),'className',coalesce((select name from public.classes where id=coalesce(enrollment.class_id,student_row.class_id)),'Not assigned'),
     'community',coalesce((select name from public.communities where id=coalesce(enrollment.community_id,student_row.community_id)),'Not recorded'),
     'comment',student_row.comment,'photoPath',student_row.photo_path),
   'guardian',case when guardian_row.id is null then null else jsonb_build_object('name',guardian_row.name,'phones',guardian_row.phone_numbers,'email',guardian_row.email) end,
   'fees',(select to_jsonb(f)||jsonb_build_object('previousDebt',(select amount from previous_debt)) from fee_summary f),
   'subjects',coalesce((select jsonb_agg(cs order by cs.name) from class_subjects cs),'[]'::jsonb),
   'results',coalesce((select jsonb_agg(sc order by sc.subject) from scores sc),'[]'::jsonb),
   'payments',coalesce((select jsonb_agg(pr order by pr.date desc,pr.id desc) from payment_rows pr),'[]'::jsonb)
 ) into result;
 return result;
end $$;

drop policy if exists student_own_portrait_read on storage.objects;
create policy student_own_portrait_read on storage.objects for select to authenticated
using(bucket_id='student-photos' and app_private.role()='student' and exists(
 select 1 from public.students s where s.profile_id=auth.uid() and s.id::text=(storage.foldername(name))[1]
));

revoke all on function public.student_portal() from public,anon,authenticated;
grant execute on function public.student_portal() to authenticated;

