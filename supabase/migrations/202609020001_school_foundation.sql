-- Fresh Wesley backend. No legacy records are imported.
create schema if not exists app_private;
revoke create on schema public from public, anon, authenticated;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema app_private revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges in schema app_private revoke execute on functions from anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  role text not null check (role in ('admin','secretary','teacher','student')),
  display_name text not null check (length(trim(display_name)) > 0),
  email text, is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create function app_private.role() returns text language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;
create function app_private.require_staff(p_admin boolean default false) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(app_private.role(),'') not in ('admin','secretary') or (p_admin and app_private.role() <> 'admin') then
    raise exception 'This action is not permitted' using errcode = '42501';
  end if;
end $$;
grant execute on function app_private.role() to authenticated;

create table public.classes (
  id text primary key, name text not null, sort_order integer not null unique,
  next_class_id text references public.classes(id), sponsorship_eligible boolean not null
);
create table public.communities (id text primary key, name text not null unique);
create table public.sponsors (id text primary key, name text not null unique);
create table public.guardians (
  id uuid primary key default gen_random_uuid(), name text not null check (length(trim(name)) > 0),
  phone_numbers text[] not null default '{}', email text, updated_at timestamptz not null default now()
);
create table public.teachers (
  id uuid primary key default gen_random_uuid(), name text not null check (length(trim(name)) > 0),
  phone_numbers text[] not null default '{}', email text, is_active boolean not null default true,
  profile_id uuid unique references public.profiles(id), updated_at timestamptz not null default now()
);
create table public.students (
  id uuid primary key default gen_random_uuid(), admission_number text not null unique check (admission_number ~ '^[A-Z0-9]+$'),
  name text not null check (length(trim(name)) > 0), gender text not null check (gender in ('Female','Male')),
  age integer not null check (age between 1 and 100), class_id text not null references public.classes(id),
  community_id text not null references public.communities(id), guardian_id uuid references public.guardians(id),
  status text not null default 'active' check (status in ('active','left','graduated')),
  registered_before boolean not null default false, comment text not null default '',
  profile_id uuid unique references public.profiles(id), updated_at timestamptz not null default now()
);
create table public.academic_periods (
  id uuid primary key default gen_random_uuid(), session text not null check (session ~ '^[0-9]{4}/[0-9]{4}$' and right(session,4)::int = left(session,4)::int+1),
  term integer not null check (term between 1 and 3),
  period_order integer generated always as (left(session,4)::integer * 3 + term) stored,
  status text not null default 'draft' check (status in ('draft','active','closed')),
  model text not null default 'B' check (model in ('A','B')),
  registration_amount numeric(14,2) not null default 1000 check (registration_amount >= 0),
  config_version bigint not null default 1, approved_at timestamptz, approved_by uuid references public.profiles(id),
  opened_at timestamptz, closed_at timestamptz, unique(session,term)
);
create unique index only_one_active_period on public.academic_periods(status) where status = 'active';
create table public.school_state (
  id boolean primary key default true check (id), active_period_id uuid not null references public.academic_periods(id),
  revision bigint not null default 1
);
create table public.student_enrollments (
  student_id uuid not null references public.students(id), period_id uuid not null references public.academic_periods(id),
  class_id text not null references public.classes(id), community_id text not null references public.communities(id),
  age integer not null check (age between 1 and 100), status text not null check (status in ('active','left','graduated')),
  repeating boolean not null default false, jean boolean not null default false,
  parent_override numeric(14,2) check (parent_override >= 0), override_reason text,
  primary key(student_id,period_id), check (parent_override is null or coalesce(length(trim(override_reason)),0) >= 5)
);
create table public.reference_fee_templates (
  class_id text references public.classes(id), term integer check (term between 1 and 3),
  tuition numeric(14,2) not null, parent_contribution numeric(14,2) not null,
  graduation numeric(14,2) not null default 0, primary key(class_id,term)
);
create table public.class_fee_rates (
  period_id uuid references public.academic_periods(id), class_id text references public.classes(id),
  tuition numeric(14,2) not null check(tuition >= 0),
  parent_contribution numeric(14,2) not null check(parent_contribution >= 0 and parent_contribution <= tuition),
  graduation numeric(14,2) not null default 0 check(graduation >= 0), primary key(period_id,class_id)
);
create table public.community_sponsor_rates (
  period_id uuid references public.academic_periods(id), community_id text references public.communities(id),
  sponsor_id text references public.sponsors(id) check (sponsor_id <> 'jean'),
  weight numeric(10,6) not null check (weight between 0 and 100), primary key(period_id,community_id,sponsor_id)
);
create table public.billing_snapshots (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references public.students(id),
  period_id uuid not null references public.academic_periods(id), configuration_version bigint not null,
  details jsonb not null, created_at timestamptz not null default now(), unique(student_id,period_id)
);
create table public.charges (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references public.students(id),
  period_id uuid not null references public.academic_periods(id), snapshot_id uuid references public.billing_snapshots(id),
  payer_type text not null check(payer_type in ('parent','sponsor')), sponsor_id text references public.sponsors(id),
  category text not null check(category in ('registration','tuition','graduation','opening_debt')),
  amount numeric(14,2) not null check(amount >= 0), created_at timestamptz not null default now(),
  check ((payer_type = 'parent' and sponsor_id is null) or (payer_type = 'sponsor' and sponsor_id is not null and category = 'tuition')),
  unique nulls not distinct(student_id,period_id,snapshot_id,category,payer_type,sponsor_id)
);
create unique index lifetime_registration on public.charges(student_id) where category = 'registration';
create table public.charge_adjustments (
  id uuid primary key default gen_random_uuid(), charge_id uuid not null references public.charges(id),
  delta numeric(14,2) not null check(delta <> 0), reason text not null check(length(trim(reason)) >= 5),
  actor_id uuid not null references public.profiles(id), created_at timestamptz not null default now()
);
create table public.receipts (
  id uuid primary key default gen_random_uuid(), request_id uuid not null unique, request_payload jsonb not null,
  payer_type text not null check(payer_type in ('parent','sponsor')), student_id uuid references public.students(id),
  sponsor_id text references public.sponsors(id), posting_period_id uuid not null references public.academic_periods(id),
  amount numeric(14,2) not null check(amount > 0), received_on date not null,
  memo text not null default '', created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(),
  check ((payer_type='parent' and student_id is not null and sponsor_id is null) or (payer_type='sponsor' and sponsor_id is not null and student_id is null))
);
create table public.payment_allocations (
  receipt_id uuid references public.receipts(id), charge_id uuid references public.charges(id),
  amount numeric(14,2) not null check(amount > 0), primary key(receipt_id,charge_id)
);
create table public.receipt_reversals (
  receipt_id uuid primary key references public.receipts(id), posting_period_id uuid not null references public.academic_periods(id),
  reason text not null check(length(trim(reason)) >= 5), actor_id uuid not null references public.profiles(id), created_at timestamptz not null default now()
);
create table public.subjects (id uuid primary key default gen_random_uuid(), name text not null, class_id text not null references public.classes(id), unique(name,class_id));
create table public.teacher_assignments (
  teacher_id uuid references public.teachers(id), subject_id uuid references public.subjects(id),
  period_id uuid references public.academic_periods(id), primary key(teacher_id,subject_id,period_id)
);
create table public.results (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references public.students(id),
  period_id uuid not null references public.academic_periods(id), subject_id uuid not null references public.subjects(id),
  ca_score integer not null check(ca_score between 0 and 40), exam_score integer not null check(exam_score between 0 and 60),
  total integer generated always as (ca_score + exam_score) stored, published boolean not null default false,
  updated_at timestamptz not null default now(), unique(student_id,period_id,subject_id)
);
create table public.period_declarations (
  id uuid primary key default gen_random_uuid(), request_id uuid not null unique, request_payload jsonb not null,
  source_period_id uuid not null references public.academic_periods(id), target_period_id uuid not null unique references public.academic_periods(id),
  preview jsonb not null, actor_id uuid not null references public.profiles(id), created_at timestamptz not null default now()
);
create table public.audit_events (
  id bigint generated always as identity primary key, actor_id uuid references public.profiles(id),
  action text not null, entity_id text, before_value jsonb, after_value jsonb, reason text,
  created_at timestamptz not null default now()
);
create table public.account_provisioning (
  id uuid primary key default gen_random_uuid(), role text not null check(role in ('student','teacher','secretary')),
  subject_id uuid, login_identifier text not null unique, auth_email text not null unique,
  display_name text not null, profile_id uuid unique references public.profiles(id),
  created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(),
  unique(role,subject_id)
);

create index enrollments_period on public.student_enrollments(period_id,status);
create index charges_student_period on public.charges(student_id,period_id);
create index charges_sponsor on public.charges(sponsor_id,period_id);
create index allocations_charge on public.payment_allocations(charge_id);
create index adjustments_charge on public.charge_adjustments(charge_id);
create index results_student_period on public.results(student_id,period_id);
create index receipts_period on public.receipts(posting_period_id);

create function app_private.owns_student(p_student uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.students where id=p_student and profile_id=auth.uid()) and app_private.role()='student'
$$;
create function app_private.teaches_student(p_student uuid, p_period uuid default null) returns boolean language sql stable security definer set search_path = '' as $$
  select app_private.role()='teacher' and exists (
    select 1 from public.teachers t join public.teacher_assignments a on a.teacher_id=t.id
    join public.subjects s on s.id=a.subject_id join public.student_enrollments e on e.class_id=s.class_id and e.period_id=a.period_id
    where t.profile_id=auth.uid() and t.is_active and e.student_id=p_student and (p_period is null or e.period_id=p_period)
  )
$$;
grant execute on function app_private.owns_student(uuid), app_private.teaches_student(uuid,uuid) to authenticated;

-- No authenticated role receives direct DML. Mutations go through bounded RPCs.
do $$ declare t text; begin
  foreach t in array array['profiles','classes','communities','sponsors','guardians','teachers','students','academic_periods','school_state','student_enrollments','reference_fee_templates','class_fee_rates','community_sponsor_rates','billing_snapshots','charges','charge_adjustments','receipts','payment_allocations','receipt_reversals','subjects','teacher_assignments','results','period_declarations','audit_events','account_provisioning'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('grant all on public.%I to service_role',t);
    execute format('create policy staff_read on public.%I for select to authenticated using (app_private.role() in (''admin'',''secretary''))',t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;
drop policy staff_read on public.account_provisioning;
create policy admin_read on public.account_provisioning for select to authenticated using(app_private.role()='admin');
drop policy staff_read on public.audit_events;
create policy admin_read on public.audit_events for select to authenticated using(app_private.role()='admin');
drop policy staff_read on public.profiles;
create policy profile_read on public.profiles for select to authenticated using(id=auth.uid() or app_private.role()='admin');
create policy own_students on public.students for select to authenticated using(app_private.owns_student(id) or app_private.teaches_student(id));
create policy own_enrollments on public.student_enrollments for select to authenticated using(app_private.owns_student(student_id) or app_private.teaches_student(student_id,period_id));
create policy own_results on public.results for select to authenticated using((published and app_private.owns_student(student_id)) or app_private.teaches_student(student_id,period_id));
create policy own_parent_charges on public.charges for select to authenticated using(payer_type='parent' and app_private.owns_student(student_id));
create policy own_guardian on public.guardians for select to authenticated using(exists(select 1 from public.students s where s.guardian_id=guardians.id and app_private.owns_student(s.id)));
create policy own_receipt on public.receipts for select to authenticated using(payer_type='parent' and app_private.owns_student(student_id));
create policy own_allocation on public.payment_allocations for select to authenticated using(exists(select 1 from public.charges c where c.id=charge_id and c.payer_type='parent' and app_private.owns_student(c.student_id)));
create policy own_adjustment on public.charge_adjustments for select to authenticated using(exists(select 1 from public.charges c where c.id=charge_id and c.payer_type='parent' and app_private.owns_student(c.student_id)));
create policy own_reversal on public.receipt_reversals for select to authenticated using(exists(select 1 from public.receipts r where r.id=receipt_id and app_private.owns_student(r.student_id)));
do $$ declare t text; begin
  foreach t in array array['classes','communities','academic_periods','subjects','school_state'] loop
    execute format('create policy catalog_read on public.%I for select to authenticated using(app_private.role() is not null)',t);
  end loop;
end $$;

create function app_private.audit(p_action text,p_entity text,p_before jsonb default null,p_after jsonb default null,p_reason text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_events(actor_id,action,entity_id,before_value,after_value,reason) values(auth.uid(),p_action,p_entity,p_before,p_after,p_reason)
$$;
create function app_private.bump() returns void language sql security definer set search_path = '' as $$
  update public.school_state set revision=revision+1 where id
$$;

insert into public.classes(id,name,sort_order,sponsorship_eligible) values
 ('pre-nursery','Pre-Nursery',0,false),('nursery-1','Nursery 1',1,false),('nursery-2','Nursery 2',2,true),
 ('basic-1','Basic 1',3,true),('basic-2','Basic 2',4,true),('basic-3','Basic 3',5,true),
 ('basic-4','Basic 4',6,true),('basic-5','Basic 5',7,true),('basic-6','Basic 6',8,true);
update public.classes c set next_class_id=n.id from public.classes n where n.sort_order=c.sort_order+1;
insert into public.communities values ('ikot-ebak','Ikot Ebak'),('ikot-esse','Ikot Esse'),('nto-nsek','Nto Nsek'),('ukana','Ukana'),('atan-ikot-okoro','Atan Ikot Okoro'),('abia-state','Abia State'),('other','Other');
insert into public.sponsors values ('auf','AUF'),('eaf','EAF'),('drf','DRF'),('jean','Jean Scholarship');
insert into public.reference_fee_templates
select c.id,t,
  (case when c.sort_order<2 then 5950 when c.sort_order=2 then 8945 when c.sort_order<=5 then 8620 else 9610 end)+(case when t>1 then 1000 else 0 end),
  (case when c.sort_order<2 then 5950 when c.sort_order=2 then 4550 when c.sort_order<=5 then 4400 else 4850 end)+(case when t>1 then 1000 else 0 end),
  case when t=3 then 1000 else 0 end
from public.classes c cross join generate_series(1,3) t;
insert into public.academic_periods(session,term,status,opened_at) values('2026/2027',1,'active',now());
insert into public.school_state(active_period_id) select id from public.academic_periods;
insert into public.class_fee_rates select p.id,f.class_id,f.tuition,f.parent_contribution,f.graduation from public.academic_periods p join public.reference_fee_templates f on f.term=p.term;
insert into public.community_sponsor_rates select p.id,v.community,v.sponsor,v.weight from public.academic_periods p cross join (values ('ikot-ebak','auf',80),('ikot-ebak','eaf',10),('ikot-esse','drf',80),('nto-nsek','drf',80)) v(community,sponsor,weight);
