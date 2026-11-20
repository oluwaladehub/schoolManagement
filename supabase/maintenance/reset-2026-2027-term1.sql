-- One-time reset authorized on 2026-11-20 for School Management only:
-- tlgucfacobnjyzqkxiuw. Not a migration; never apply automatically.
-- Back up public data and student Auth records before execution.
-- This file deliberately rolls back. Commit only an explicitly reviewed copy.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

lock table public.school_state,public.students,public.student_enrollments,
  public.receipts,public.results,public.profiles in exclusive mode;

do $$
declare target uuid; staff_count integer; teacher_count integer; subject_count integer;
begin
  select id into strict target from public.academic_periods where session='2026/2027' and term=1;
  if target is distinct from '67a9d8a0-2cc4-42eb-93e5-069811535ebb'::uuid then
    raise exception 'Unexpected target period; rerun preflight';
  end if;
  if (select count(*) from public.students)<>7
    or (select count(*) from public.profiles where role='student')<>1
    or (select count(*) from public.receipts)<>0
    or (select count(*) from public.results)<>0
    or (select count(*) from public.charges)<>7
    or (select count(*) from public.academic_periods)<>2 then
    raise exception 'Data changed since inventory; take a new backup and review';
  end if;
  select count(*) into staff_count from public.profiles where role<>'student';
  select count(*) into teacher_count from public.teachers;
  select count(*) into subject_count from public.subjects;

  create temp table reset_student_logins on commit drop as
    select id from public.profiles where role='student';
  if exists(select 1 from public.students s join public.profiles p on p.id=s.profile_id where p.role<>'student') then
    raise exception 'A student links to a staff account; manual review required';
  end if;

  delete from public.receipt_reversals;
  delete from public.payment_allocations;
  delete from public.charge_adjustments;
  delete from public.receipts;
  delete from public.charges;
  delete from public.billing_snapshots;
  delete from public.results;
  delete from public.student_enrollments;
  delete from public.account_provisioning where role='student';
  delete from public.students;
  delete from public.guardians;
  -- Retain audit history, including its snapshots; detach deleted actors only.
  update public.audit_events set actor_id=null where actor_id in (select id from reset_student_logins);
  delete from public.profiles where id in (select id from reset_student_logins);
  delete from auth.users where id in (select id from reset_student_logins);

  delete from public.period_declarations;
  delete from public.class_fee_rates;
  delete from public.community_sponsor_rates;
  delete from public.reference_fee_templates;
  -- Keep current-term teaching assignments and class settings.
  delete from public.teacher_assignments where period_id<>target;
  delete from public.class_period_settings where period_id<>target;
  update public.subjects set introduced_period_id=target,retired_period_id=null;
  update public.school_state set active_period_id=target,revision=revision+1;
  delete from public.academic_periods where id<>target;
  update public.academic_periods set status='active',approved_at=null,approved_by=null,
    registration_amount=0,config_version=config_version+1,opened_at=now(),closed_at=null where id=target;

  if (select count(*) from public.profiles where role<>'student')<>staff_count
    or (select count(*) from public.teachers)<>teacher_count
    or (select count(*) from public.subjects)<>subject_count then
    raise exception 'Staff or subject preservation check failed';
  end if;
  if exists(select 1 from public.students) or exists(select 1 from public.charges)
    or exists(select 1 from auth.users where id in (select id from reset_student_logins)) then
    raise exception 'Student reset verification failed';
  end if;
  insert into public.audit_events(action,entity_id,after_value,reason)
  values('maintenance_reset',target::text,jsonb_build_object('session','2026/2027','term',1,'fees_approved',false),
    'Owner authorized clearing all students, student logins, term and fee records on 2026-11-20; private backup taken');
end $$;

select 'reset_preview' as section,jsonb_build_object(
  'students',(select count(*) from public.students),
  'student_profiles',(select count(*) from public.profiles where role='student'),
  'charges',(select count(*) from public.charges),
  'fee_rates',(select count(*) from public.class_fee_rates),
  'staff_profiles',(select count(*) from public.profiles where role<>'student'),
  'teachers',(select count(*) from public.teachers),
  'subjects',(select count(*) from public.subjects),
  'assignments',(select count(*) from public.teacher_assignments),
  'periods',(select jsonb_agg(to_jsonb(p)) from public.academic_periods p)
) as details;

rollback;
