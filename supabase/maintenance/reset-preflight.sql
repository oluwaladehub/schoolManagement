-- Read-only inventory. Does not return pupil names, emails or passwords.
begin transaction read only;

select 'columns' as section, coalesce(jsonb_agg(to_jsonb(c) order by c.table_name,c.ordinal_position),'[]') as details
from information_schema.columns c where c.table_schema='public'
union all
select 'constraints' as section, coalesce(jsonb_agg(jsonb_build_object(
  'table',c.conrelid::regclass::text,'name',c.conname,'definition',pg_get_constraintdef(c.oid)
) order by c.conrelid::regclass::text,c.conname),'[]') as details
from pg_constraint c join pg_namespace n on n.oid=c.connamespace
where n.nspname='public'
union all
select 'triggers' as section, coalesce(jsonb_agg(jsonb_build_object(
  'table',t.tgrelid::regclass::text,'definition',pg_get_triggerdef(t.oid)
)),'[]') as details
from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and not t.tgisinternal
union all
select 'periods' as section, coalesce(jsonb_agg(to_jsonb(p) order by p.period_order),'[]') as details
from public.academic_periods p
union all
select 'school_state' as section, coalesce(jsonb_agg(to_jsonb(s)),'[]') as details from public.school_state s
union all
select 'row_counts' as section, jsonb_object_agg(table_name,row_count) as details from (
  select 'students' as table_name,count(*) as row_count from public.students
  union all select 'guardians',count(*) from public.guardians
  union all select 'student_enrollments',count(*) from public.student_enrollments
  union all select 'results',count(*) from public.results
  union all select 'billing_snapshots',count(*) from public.billing_snapshots
  union all select 'charges',count(*) from public.charges
  union all select 'charge_adjustments',count(*) from public.charge_adjustments
  union all select 'receipts',count(*) from public.receipts
  union all select 'payment_allocations',count(*) from public.payment_allocations
  union all select 'receipt_reversals',count(*) from public.receipt_reversals
  union all select 'academic_periods',count(*) from public.academic_periods
  union all select 'period_declarations',count(*) from public.period_declarations
  union all select 'class_fee_rates',count(*) from public.class_fee_rates
  union all select 'community_sponsor_rates',count(*) from public.community_sponsor_rates
  union all select 'reference_fee_templates',count(*) from public.reference_fee_templates
  union all select 'teacher_assignments',count(*) from public.teacher_assignments
  union all select 'class_period_settings',count(*) from public.class_period_settings
  union all select 'subjects',count(*) from public.subjects
  union all select 'teachers',count(*) from public.teachers
  union all select 'student_profiles',count(*) from public.profiles where role='student'
  union all select 'staff_profiles',count(*) from public.profiles where role<>'student'
  union all select 'student_provisioning',count(*) from public.account_provisioning where role='student'
  union all select 'audit_events',count(*) from public.audit_events
  union all select 'student_photos',count(*) from storage.objects where bucket_id='student-photos'
) counts
union all
select 'fee_rates' as section,coalesce(jsonb_agg(to_jsonb(f)),'[]') as details from public.class_fee_rates f
union all
select 'reference_fee_templates' as section,coalesce(jsonb_agg(to_jsonb(f)),'[]') as details from public.reference_fee_templates f
union all
select 'maintenance_functions' as section,coalesce(jsonb_agg(jsonb_build_object(
  'name',p.proname,'definition',pg_get_functiondef(p.oid)
)),'[]') as details from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','app_private') and p.proname in ('delete_student','bump','audit','require_staff');

commit;

