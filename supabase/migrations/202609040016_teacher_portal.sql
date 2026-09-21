-- Teacher workspace: narrowly scoped class, guardian, fee-status and result access.
create function public.teacher_portal(p_period uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  teacher_row public.teachers;
  chosen public.academic_periods;
  result jsonb;
begin
  if app_private.role()<>'teacher' then raise exception 'This workspace requires an active teacher account' using errcode='42501'; end if;
  select * into teacher_row from public.teachers where profile_id=auth.uid() and is_active and is_teaching_staff;
  if not found then raise exception 'No active teacher record is linked to this login' using errcode='42501'; end if;
  select * into chosen from public.academic_periods where id=coalesce(p_period,(select active_period_id from public.school_state));
  if not found or chosen.id<>(select active_period_id from public.school_state) then raise exception 'Teachers can open the active academic period only'; end if;

  with assignments as (
    select s.id subject_id,s.name subject,s.class_id,c.name class_name
    from public.teacher_assignments a join public.subjects s on s.id=a.subject_id join public.classes c on c.id=s.class_id
    where a.teacher_id=teacher_row.id and a.period_id=chosen.id and a.revoked_at is null
  ), students as (
    select r.id,r."admissionNumber",r.name,r.gender,r.age,r."classId",r."className",r.community,r.status,
      r.guardian,r."guardianPhones",g.email "guardianEmail",r."parentDue",r."oldDebt"
    from app_private.register_rows(chosen.id) r
    join public.students st on st.id=r.id left join public.guardians g on g.id=st.guardian_id
    where r."classId" in (select class_id from assignments)
  ), scores as (
    select r.student_id,r.subject_id,r.ca_score,r.exam_score,r.total,r.published,r.updated_at
    from public.results r join assignments a on a.subject_id=r.subject_id
    join public.student_enrollments e on e.student_id=r.student_id and e.period_id=r.period_id and e.class_id=a.class_id
    where r.period_id=chosen.id
  )
  select jsonb_build_object(
    'teacher',jsonb_build_object('id',teacher_row.id,'name',teacher_row.name,'title',teacher_row.title,
      'phone_numbers',teacher_row.phone_numbers,'email',teacher_row.email,'date_of_birth',teacher_row.date_of_birth,
      'age',case when teacher_row.date_of_birth is null then null else extract(year from age(current_date,teacher_row.date_of_birth))::int end,
      'photo_path',teacher_row.photo_path),
    'period',to_jsonb(chosen),
    'assignments',coalesce((select jsonb_agg(a order by a.class_name,a.subject) from assignments a),'[]'::jsonb),
    'students',coalesce((select jsonb_agg(s order by s."className",s.name) from students s),'[]'::jsonb),
    'results',coalesce((select jsonb_agg(sc order by sc.student_id,sc.subject_id) from scores sc),'[]'::jsonb)
  ) into result;
  return result;
end $$;

create function public.teacher_save_result_checked(p_student uuid,p_period uuid,p_subject uuid,p_ca integer,p_exam integer,p_published boolean,p_expected timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare teacher_id uuid; subject_class text; existing_time timestamptz; before_row jsonb;
begin
  if app_private.role()<>'teacher' then raise exception 'This action requires an active teacher account' using errcode='42501'; end if;
  select id into teacher_id from public.teachers where profile_id=auth.uid() and is_active and is_teaching_staff;
  if teacher_id is null then raise exception 'No active teacher record is linked to this login' using errcode='42501'; end if;
  if p_period<>(select active_period_id from public.school_state) then raise exception 'Teachers can update the active period only'; end if;
  select s.class_id into subject_class from public.teacher_assignments a join public.subjects s on s.id=a.subject_id
    where a.teacher_id=teacher_id and a.subject_id=p_subject and a.period_id=p_period and a.revoked_at is null;
  if subject_class is null then raise exception 'You are not assigned to this subject' using errcode='42501'; end if;
  if not exists(select 1 from public.student_enrollments where student_id=p_student and period_id=p_period and class_id=subject_class and status='active') then
    raise exception 'Choose an active student from the assigned class';
  end if;
  if p_ca not between 0 and 40 or p_exam not between 0 and 60 then raise exception 'CA must be 0–40 and exam must be 0–60'; end if;
  perform 1 from public.school_state where id for update;
  select updated_at,to_jsonb(r) into existing_time,before_row from public.results r where student_id=p_student and period_id=p_period and subject_id=p_subject;
  if existing_time is distinct from p_expected then raise exception 'This result changed. Reload before saving'; end if;
  insert into public.results(student_id,period_id,subject_id,ca_score,exam_score,published)
    values(p_student,p_period,p_subject,p_ca,p_exam,p_published)
  on conflict(student_id,period_id,subject_id) do update set ca_score=excluded.ca_score,exam_score=excluded.exam_score,published=excluded.published,updated_at=clock_timestamp();
  perform app_private.audit('teacher_save_result',p_student::text,before_row,
    jsonb_build_object('period',p_period,'subject',p_subject,'ca',p_ca,'exam',p_exam,'published',p_published));
  perform app_private.bump();
end $$;

create policy teacher_own_staff_portrait_read on storage.objects for select to authenticated
using(bucket_id='staff-photos' and app_private.role()='teacher' and exists(
  select 1 from public.teachers t where t.profile_id=auth.uid() and t.is_active and t.id::text=(storage.foldername(name))[1]
));

revoke all on function public.teacher_portal(uuid),public.teacher_save_result_checked(uuid,uuid,uuid,integer,integer,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.teacher_portal(uuid),public.teacher_save_result_checked(uuid,uuid,uuid,integer,integer,boolean,timestamptz) to authenticated;
