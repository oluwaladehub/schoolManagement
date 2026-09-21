-- Shared school settings and the active term's previous-term leaderboard.
create table public.school_settings (
 id boolean primary key default true check(id),
 school_name text not null check(length(trim(school_name)) between 1 and 120),
 motto text not null default '' check(length(motto)<=240),
 address text not null default '' check(length(address)<=500),
 phone text not null default '' check(length(phone)<=80),
 email text not null default '' check(length(email)<=254 and (email='' or email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')),
 version bigint not null default 1,
 updated_at timestamptz not null default clock_timestamp()
);
insert into public.school_settings(school_name) values('Wesley School');
alter table public.school_settings enable row level security;
revoke all on public.school_settings from public,anon,authenticated;
grant select on public.school_settings to authenticated;
grant all on public.school_settings to service_role;
create policy staff_read on public.school_settings for select to authenticated using(app_private.role() in ('admin','secretary'));

create function public.save_school_settings(p_version bigint,p_name text,p_motto text,p_address text,p_phone text,p_email text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare previous public.school_settings; updated public.school_settings;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 select * into previous from public.school_settings where id for update;
 if previous.version is distinct from p_version then raise exception 'School settings changed. Reload the saved details before editing'; end if;
 update public.school_settings set school_name=trim(p_name),motto=trim(p_motto),address=trim(p_address),phone=trim(p_phone),email=trim(p_email),version=version+1,updated_at=clock_timestamp()
 where id returning * into updated;
 perform app_private.audit('school_settings','school',to_jsonb(previous),to_jsonb(updated)); perform app_private.bump();
 return to_jsonb(updated);
end $$;

create or replace function public.school_context() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform app_private.require_staff();
 return jsonb_build_object('state',(select to_jsonb(s) from public.school_state s),
 'periods',(select jsonb_agg(p order by period_order desc) from public.academic_periods p),
 'classes',(select jsonb_agg(c order by sort_order) from public.classes c),
 'communities',(select jsonb_agg(c order by name) from public.communities c),
 'sponsors',(select jsonb_agg(s order by name) from public.sponsors s),
 'settings',(select to_jsonb(s) from public.school_settings s));
end $$;

create function public.previous_term_leaders() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare active public.academic_periods; previous public.academic_periods; output jsonb;
begin
 perform app_private.require_staff();
 select p.* into active from public.academic_periods p join public.school_state st on st.active_period_id=p.id;
 select * into previous from public.academic_periods where period_order=active.period_order-1 and status='closed';
 if previous.id is null then return jsonb_build_object('current',to_jsonb(active),'previous',null,'leaders','[]'::jsonb,'qualified',0); end if;
 with scores as (
   select st.id,st.name,st.admission_number,c.name class_name,count(sub.id) subjects,avg(r.total) average,
     count(r.id) filter(where r.published) published
   from public.student_enrollments en join public.students st on st.id=en.student_id join public.classes c on c.id=en.class_id
   join public.subjects sub on sub.class_id=en.class_id and app_private.subject_in_period(sub.id,previous.id)
   left join public.results r on r.student_id=en.student_id and r.period_id=en.period_id and r.subject_id=sub.id
   where en.period_id=previous.id and en.status='active'
   group by st.id,st.name,st.admission_number,c.name
 ), ranked as (
   select id,name,admission_number,class_name,subjects,average,rank() over(order by average desc) rank,
     count(*) over(partition by average)>1 tied
   from scores where subjects>0 and published=subjects
 ), top_three as (select * from ranked order by average desc,admission_number,id limit 3)
 select jsonb_build_object('current',to_jsonb(active),'previous',to_jsonb(previous),'qualified',(select count(*) from ranked),
   'leaders',coalesce((select jsonb_agg(t order by average desc,admission_number,id) from top_three t),'[]'::jsonb)) into output;
 return output;
end $$;

create function public.academic_archive(p_offset integer default 0,p_limit integer default 20) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare output jsonb;
begin
 perform app_private.require_staff(true);
 if p_offset is null or p_limit is null or p_offset<0 or p_limit<1 or p_limit>100 then raise exception 'Invalid archive page'; end if;
 with periods as (select * from public.academic_periods where status<>'draft'),
 page as (select * from periods order by period_order desc offset p_offset limit p_limit),
 records as (select p.*,
   (select count(*) from public.student_enrollments e where e.period_id=p.id and e.status='active') students,
   (select count(*) from public.receipts r where r.posting_period_id=p.id and r.payer_type='parent') receipts,
   (select count(*) from public.results r where r.period_id=p.id) results
   from page p)
 select jsonb_build_object('total',(select count(*) from periods),'records',coalesce((select jsonb_agg(r order by period_order desc) from records r),'[]'::jsonb)) into output;
 return output;
end $$;

revoke execute on function public.save_school_settings(bigint,text,text,text,text,text),public.previous_term_leaders(),public.academic_archive(integer,integer) from public,anon,authenticated;
grant execute on function public.save_school_settings(bigint,text,text,text,text,text),public.previous_term_leaders(),public.academic_archive(integer,integer) to authenticated;
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='school_settings') then
   alter publication supabase_realtime add table public.school_settings;
 end if;
end $$;
select app_private.bump();
