-- Academic workspace, adapted from Wesley without copying its legacy schema.
alter table public.teachers add column title text not null default 'Teacher';
alter table public.teachers add column is_teaching_staff boolean not null default true;
alter table public.teachers add column date_of_birth date check(date_of_birth<=current_date);
alter table public.subjects add column introduced_period_id uuid references public.academic_periods(id);
alter table public.subjects add column retired_period_id uuid references public.academic_periods(id);
alter table public.subjects add column updated_at timestamptz not null default clock_timestamp();
update public.subjects s set introduced_period_id=coalesce((
 select p.id from public.academic_periods p where exists(select 1 from public.results r where r.subject_id=s.id and r.period_id=p.id)
 or exists(select 1 from public.teacher_assignments a where a.subject_id=s.id and a.period_id=p.id) order by p.period_order limit 1
),(select active_period_id from public.school_state));
alter table public.subjects alter column introduced_period_id set not null;
alter table public.teacher_assignments add column revoked_at timestamptz;
alter table public.teacher_assignments add column revocation_reason text;
create table public.class_period_settings (
 class_id text references public.classes(id), period_id uuid references public.academic_periods(id),
 capacity integer check(capacity>=0), lead_teacher_id uuid references public.teachers(id),
 updated_at timestamptz not null default clock_timestamp(), primary key(class_id,period_id)
);
alter table public.class_period_settings enable row level security;
revoke all on public.class_period_settings from public,anon,authenticated;
grant select on public.class_period_settings to authenticated;
grant all on public.class_period_settings to service_role;
create policy staff_read on public.class_period_settings for select to authenticated using(app_private.role() in ('admin','secretary'));

create function app_private.subject_in_period(p_subject uuid,p_period uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.subjects s join public.academic_periods start_period on start_period.id=s.introduced_period_id
 join public.academic_periods viewed on viewed.id=p_period left join public.academic_periods retired on retired.id=s.retired_period_id
 where s.id=p_subject and start_period.period_order<=viewed.period_order and (retired.id is null or retired.period_order>viewed.period_order))
$$;
create function app_private.check_academic_page(p_period uuid,p_offset integer,p_limit integer) returns void language plpgsql stable security definer set search_path='' as $$
begin
 perform app_private.require_staff();
 if p_offset is null or p_limit is null or p_offset<0 or p_limit<1 or p_limit>200 then raise exception 'Invalid page'; end if;
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Choose an opened academic period'; end if;
end $$;

create function public.save_staff_profile(p_id uuid,p_name text,p_phones text[],p_email text,p_active boolean,p_title text,p_teaching boolean,p_birth_date date,p_expected timestamptz) returns uuid
language plpgsql security definer set search_path='' as $$
declare before_row public.teachers; result uuid;
begin
 perform app_private.require_staff(); perform 1 from public.school_state where id for update;
 select * into before_row from public.teachers where id=p_id;
 if p_id is not null and (not found or before_row.updated_at is distinct from p_expected) then raise exception 'Staff record changed. Reopen it before saving'; end if;
 if coalesce(length(trim(p_title)),0)=0 then raise exception 'Staff title is required'; end if;
 result:=public.save_teacher(p_id,trim(p_name),p_phones,nullif(trim(p_email),''),p_active);
 update public.teachers set title=trim(p_title),is_teaching_staff=p_teaching,date_of_birth=p_birth_date,updated_at=clock_timestamp() where id=result;
 perform app_private.audit('staff_profile',result::text,to_jsonb(before_row),(select to_jsonb(t) from public.teachers t where id=result));
 return result;
end $$;

create or replace function public.save_subject(p_id uuid,p_class text,p_name text) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; active uuid; before_row public.subjects;
begin
 perform app_private.require_staff(); select active_period_id into active from public.school_state where id for update;
 if coalesce(length(trim(p_name)),0)=0 then raise exception 'Subject name required'; end if;
 if exists(select 1 from public.subjects where class_id=p_class and lower(trim(name))=lower(trim(p_name)) and id is distinct from p_id) then raise exception 'This class already has that subject'; end if;
 if p_id is not null then
   select * into before_row from public.subjects where id=p_id;
   if not found then raise exception 'Subject not found'; end if;
   if before_row.introduced_period_id<>active or before_row.retired_period_id is not null
   or exists(select 1 from public.results where subject_id=p_id) or exists(select 1 from public.teacher_assignments where subject_id=p_id) then
     raise exception 'A historical or assigned subject cannot be renamed or moved. Preserve it and create a new subject';
   end if;
 end if;
 insert into public.subjects(id,class_id,name,introduced_period_id) values(coalesce(p_id,gen_random_uuid()),p_class,trim(p_name),active)
 on conflict(id) do update set class_id=excluded.class_id,name=excluded.name,updated_at=clock_timestamp() returning id into result;
 perform app_private.audit('save_subject',result::text,to_jsonb(before_row),jsonb_build_object('class',p_class,'name',trim(p_name))); perform app_private.bump(); return result;
end $$;

create function public.save_subject_checked(p_id uuid,p_class text,p_name text,p_period uuid,p_expected timestamptz) returns uuid language plpgsql security definer set search_path='' as $$
declare existing_time timestamptz;
begin
 perform app_private.require_staff(); perform 1 from public.school_state where id for update;
 if p_period is distinct from (select active_period_id from public.school_state) then raise exception 'The active term changed. Refresh before saving a subject'; end if;
 select updated_at into existing_time from public.subjects where id=p_id;
 if existing_time is distinct from p_expected then raise exception 'Subject changed. Reopen it before saving'; end if;
 return public.save_subject(p_id,p_class,p_name);
end $$;

create or replace function public.assign_teacher(p_teacher uuid,p_subject uuid,p_period uuid) returns void language plpgsql security definer set search_path='' as $$
declare before_row jsonb;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 if not exists(select 1 from public.academic_periods where id=p_period and status in ('active','draft')) then raise exception 'Cannot change a closed assignment'; end if;
 if not exists(select 1 from public.teachers where id=p_teacher and is_active and is_teaching_staff) then raise exception 'Choose an active teaching staff member'; end if;
 if not app_private.subject_in_period(p_subject,p_period) then raise exception 'Subject is not offered in this period'; end if;
 select to_jsonb(a) into before_row from public.teacher_assignments a where teacher_id=p_teacher and subject_id=p_subject and period_id=p_period;
 insert into public.teacher_assignments(teacher_id,subject_id,period_id) values(p_teacher,p_subject,p_period)
 on conflict(teacher_id,subject_id,period_id) do update set revoked_at=null,revocation_reason=null;
 perform app_private.audit('assign_teacher',p_teacher::text,before_row,jsonb_build_object('subject',p_subject,'period',p_period)); perform app_private.bump();
end $$;
create function public.revoke_teacher_assignment(p_teacher uuid,p_subject uuid,p_period uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare before_row jsonb;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 if not exists(select 1 from public.academic_periods where id=p_period and status in ('active','draft')) then raise exception 'Closed assignments are read-only'; end if;
 if coalesce(length(trim(p_reason)),0)<5 then raise exception 'Explain why this assignment is being revoked'; end if;
 select to_jsonb(a) into before_row from public.teacher_assignments a where teacher_id=p_teacher and subject_id=p_subject and period_id=p_period and revoked_at is null;
 if before_row is null then raise exception 'Active assignment not found'; end if;
 update public.teacher_assignments set revoked_at=clock_timestamp(),revocation_reason=p_reason where teacher_id=p_teacher and subject_id=p_subject and period_id=p_period;
 perform app_private.audit('revoke_assignment',p_teacher::text,before_row,null,p_reason); perform app_private.bump();
end $$;

create or replace function app_private.teaches_student(p_student uuid,p_period uuid default null) returns boolean language sql stable security definer set search_path='' as $$
 select app_private.role()='teacher' and exists(select 1 from public.teachers t join public.teacher_assignments a on a.teacher_id=t.id
 join public.subjects s on s.id=a.subject_id join public.student_enrollments e on e.class_id=s.class_id and e.period_id=a.period_id
 where t.profile_id=auth.uid() and t.is_active and t.is_teaching_staff and a.revoked_at is null and e.student_id=p_student and (p_period is null or e.period_id=p_period))
$$;
create or replace function app_private.teaches_subject(p_subject uuid,p_period uuid) returns boolean language sql stable security definer set search_path='' as $$
 select app_private.role()='teacher' and exists(select 1 from public.teachers t join public.teacher_assignments a on a.teacher_id=t.id
 where t.profile_id=auth.uid() and t.is_active and t.is_teaching_staff and a.revoked_at is null and a.subject_id=p_subject and a.period_id=p_period)
$$;

create function public.save_class_settings(p_class text,p_period uuid,p_capacity integer,p_teacher uuid,p_expected timestamptz) returns void language plpgsql security definer set search_path='' as $$
declare before_row public.class_period_settings;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 if p_period<>(select active_period_id from public.school_state) then raise exception 'Class settings are editable only in the active term'; end if;
 select * into before_row from public.class_period_settings where class_id=p_class and period_id=p_period;
 if before_row.updated_at is distinct from p_expected then raise exception 'Class settings changed. Reopen the form'; end if;
 if p_teacher is not null and not exists(select 1 from public.teachers where id=p_teacher and is_active and is_teaching_staff) then raise exception 'Choose an active teacher'; end if;
 insert into public.class_period_settings(class_id,period_id,capacity,lead_teacher_id) values(p_class,p_period,p_capacity,p_teacher)
 on conflict(class_id,period_id) do update set capacity=excluded.capacity,lead_teacher_id=excluded.lead_teacher_id,updated_at=clock_timestamp();
 perform app_private.audit('class_settings',p_class,to_jsonb(before_row),jsonb_build_object('period',p_period,'capacity',p_capacity,'teacher',p_teacher)); perform app_private.bump();
end $$;

create or replace function public.save_result(p_student uuid,p_period uuid,p_subject uuid,p_ca integer,p_exam integer,p_published boolean,p_reason text default null) returns void language plpgsql security definer set search_path='' as $$
declare before_row jsonb;
begin
 perform app_private.require_staff(); perform 1 from public.school_state where id for update;
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Results require an opened period'; end if;
 if p_period<>(select active_period_id from public.school_state) then
   perform app_private.require_staff(true);
   if coalesce(length(trim(p_reason)),0)<5 then raise exception 'Historical correction requires a reason'; end if;
 end if;
 select to_jsonb(r) into before_row from public.results r where student_id=p_student and period_id=p_period and subject_id=p_subject;
 if before_row is null and not exists(select 1 from public.student_enrollments en join public.subjects s on s.class_id=en.class_id
 where en.student_id=p_student and en.period_id=p_period and app_private.subject_in_period(s.id,p_period) and s.id=p_subject) then raise exception 'Subject is not offered in the enrolled class and term'; end if;
 insert into public.results(student_id,period_id,subject_id,ca_score,exam_score,published) values(p_student,p_period,p_subject,p_ca,p_exam,p_published)
 on conflict(student_id,period_id,subject_id) do update set ca_score=excluded.ca_score,exam_score=excluded.exam_score,published=excluded.published,updated_at=clock_timestamp();
 perform app_private.audit('save_result',p_student::text,before_row,jsonb_build_object('period',p_period,'subject',p_subject,'ca',p_ca,'exam',p_exam,'published',p_published),p_reason); perform app_private.bump();
end $$;
create function public.save_result_checked(p_student uuid,p_period uuid,p_subject uuid,p_ca integer,p_exam integer,p_published boolean,p_reason text,p_expected timestamptz) returns void language plpgsql security definer set search_path='' as $$
declare existing_time timestamptz;
begin
 perform app_private.require_staff(); perform 1 from public.school_state where id for update;
 select updated_at into existing_time from public.results where student_id=p_student and period_id=p_period and subject_id=p_subject;
 if existing_time is distinct from p_expected then raise exception 'Result changed since you opened it. Reload the score before saving'; end if;
 perform public.save_result(p_student,p_period,p_subject,p_ca,p_exam,p_published,p_reason);
end $$;

create function public.teacher_register(p_period uuid,p_search text default '',p_class text default '',p_status text default '',p_offset integer default 0,p_limit integer default 50) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.check_academic_page(p_period,p_offset,p_limit);
 with filtered as (select t.*,case when date_of_birth is null then null else extract(year from age(current_date,date_of_birth))::int end age,
 coalesce((select jsonb_agg(jsonb_build_object('subject_id',s.id,'subject',s.name,'class_id',s.class_id,'class_name',c.name) order by c.sort_order,s.name)
 from public.teacher_assignments a join public.subjects s on s.id=a.subject_id join public.classes c on c.id=s.class_id where a.teacher_id=t.id and a.period_id=p_period and a.revoked_at is null),'[]') assignments
 from public.teachers t where (p_search='' or concat_ws(' ',t.name,t.title,t.email,array_to_string(t.phone_numbers,' ')) ilike '%'||p_search||'%')
 and (p_status='' or (p_status='active' and t.is_active) or (p_status='inactive' and not t.is_active))
 and (p_class='' or exists(select 1 from public.teacher_assignments a join public.subjects s on s.id=a.subject_id where a.teacher_id=t.id and a.period_id=p_period and a.revoked_at is null and s.class_id=p_class))),
 page as (select * from filtered order by name,id offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from filtered),'records',coalesce(jsonb_agg(page),'[]')) into result from page;
 return result;
end $$;

create function public.subject_register(p_period uuid,p_class text default '',p_search text default '',p_offset integer default 0,p_limit integer default 50) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.check_academic_page(p_period,p_offset,p_limit);
 with filtered as (select s.*,c.name class_name,c.sort_order,
 (s.introduced_period_id=(select active_period_id from public.school_state) and not exists(select 1 from public.results r where r.subject_id=s.id) and not exists(select 1 from public.teacher_assignments a where a.subject_id=s.id)) editable,
 coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'active',t.is_active and t.is_teaching_staff) order by t.name) from public.teacher_assignments a join public.teachers t on t.id=a.teacher_id where a.subject_id=s.id and a.period_id=p_period and a.revoked_at is null),'[]') teachers
 from public.subjects s join public.classes c on c.id=s.class_id where app_private.subject_in_period(s.id,p_period) and (p_class='' or s.class_id=p_class) and (p_search='' or s.name ilike '%'||p_search||'%')),
 page as (select * from filtered order by sort_order,name,id offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from filtered),'records',coalesce(jsonb_agg(page),'[]')) into result from page;
 return result;
end $$;

create function public.class_register(p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.check_academic_page(p_period,0,1);
 select coalesce(jsonb_agg(x order by x.sort_order),'[]') into result from (
 select c.*,settings.capacity,settings.lead_teacher_id,settings.updated_at,t.name lead_teacher,
 (select count(*) from public.student_enrollments en where en.class_id=c.id and en.period_id=p_period and en.status='active') students,
 (select count(*) from public.student_enrollments en join public.students st on st.id=en.student_id where en.class_id=c.id and en.period_id=p_period and en.status='active' and st.gender='Female') girls,
 (select count(*) from public.subjects s where s.class_id=c.id and app_private.subject_in_period(s.id,p_period)) subjects,
 (select count(distinct a.teacher_id) from public.teacher_assignments a join public.subjects s on s.id=a.subject_id where s.class_id=c.id and a.period_id=p_period and a.revoked_at is null) teachers,
 f.tuition,f.parent_contribution,
 (select count(*) from public.results r join public.student_enrollments en on en.student_id=r.student_id and en.period_id=r.period_id where en.class_id=c.id and en.period_id=p_period and en.status='active' and r.published) published_results,
 (select round(avg(r.total),2) from public.results r join public.student_enrollments en on en.student_id=r.student_id and en.period_id=r.period_id where en.class_id=c.id and en.period_id=p_period and en.status='active' and r.published) average
 from public.classes c left join public.class_period_settings settings on settings.class_id=c.id and settings.period_id=p_period
 left join public.teachers t on t.id=settings.lead_teacher_id left join public.class_fee_rates f on f.class_id=c.id and f.period_id=p_period
 ) x;
 return result;
end $$;

create function public.result_register(p_period uuid,p_class text default '',p_search text default '',p_status text default '',p_offset integer default 0,p_limit integer default 50) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.check_academic_page(p_period,p_offset,p_limit);
 with students as (select st.id,st.name,st.admission_number,en.class_id,c.name class_name,en.status,c.sort_order,
 (select count(*) from public.subjects sub where sub.class_id=en.class_id and app_private.subject_in_period(sub.id,p_period)) expected,
 (select count(*) from public.subjects sub where sub.class_id=en.class_id and app_private.subject_in_period(sub.id,p_period) and not exists(select 1 from public.results r where r.subject_id=sub.id and r.student_id=st.id and r.period_id=p_period)) missing,
 (select count(*) from public.results r where r.student_id=st.id and r.period_id=p_period) entered,
 (select count(*) from public.results r where r.student_id=st.id and r.period_id=p_period and r.published) published,
 (select round(avg(r.total),2) from public.results r where r.student_id=st.id and r.period_id=p_period) average,
 (select max(r.total) from public.results r where r.student_id=st.id and r.period_id=p_period) best
 from public.student_enrollments en join public.students st on st.id=en.student_id join public.classes c on c.id=en.class_id
 where en.period_id=p_period and (p_class='' or en.class_id=p_class) and (p_search='' or concat_ws(' ',st.name,st.admission_number) ilike '%'||p_search||'%')),
 filtered as (select * from students where p_status='' or (p_status='missing' and missing>0) or (p_status='draft' and published<entered) or (p_status='published' and expected>0 and missing=0 and entered=published)),
 page as (select * from filtered order by sort_order,name,id offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from filtered),'records',coalesce(jsonb_agg(page),'[]')) into result from page;
 return result;
end $$;

create function public.result_sheet(p_student uuid,p_period uuid,p_offset integer default 0,p_limit integer default 50) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.check_academic_page(p_period,p_offset,p_limit);
 with slots as (select sub.id subject_id,sub.name subject,r.id,r.ca_score,r.exam_score,r.total,r.published,r.updated_at
 from public.subjects sub left join public.results r on r.subject_id=sub.id and r.student_id=p_student and r.period_id=p_period
 where r.id is not null or (app_private.subject_in_period(sub.id,p_period) and sub.class_id=(select class_id from public.student_enrollments where student_id=p_student and period_id=p_period))),
 page as (select * from slots order by subject,subject_id offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from slots),'records',coalesce(jsonb_agg(page),'[]')) into result from page;
 return result;
end $$;

revoke execute on function app_private.subject_in_period(uuid,uuid),app_private.check_academic_page(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.save_staff_profile(uuid,text,text[],text,boolean,text,boolean,date,timestamptz),public.revoke_teacher_assignment(uuid,uuid,uuid,text),public.save_class_settings(text,uuid,integer,uuid,timestamptz),public.save_result_checked(uuid,uuid,uuid,integer,integer,boolean,text,timestamptz),public.teacher_register(uuid,text,text,text,integer,integer),public.subject_register(uuid,text,text,integer,integer),public.class_register(uuid),public.result_register(uuid,text,text,text,integer,integer),public.result_sheet(uuid,uuid,integer,integer) to authenticated;
grant execute on function public.save_subject_checked(uuid,text,text,uuid,timestamptz) to authenticated;
do $$ declare tbl text; begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
 foreach tbl in array array['subjects','teacher_assignments','class_period_settings','classes'] loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=tbl) then execute format('alter publication supabase_realtime add table public.%I',tbl); end if;
 end loop;
 end if;
end $$;
