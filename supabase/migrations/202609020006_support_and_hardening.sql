create function public.bootstrap_administrator(p_user uuid,p_name text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.school_state where id for update;
 if exists(select 1 from public.profiles where role='admin' and id<>p_user) then raise exception 'An administrator already exists; bootstrap is closed'; end if;
 if not exists(select 1 from auth.users where id=p_user and raw_app_meta_data->>'wesley_bootstrap'='true') then raise exception 'Trusted bootstrap identity required'; end if;
 if exists(select 1 from public.profiles where id=p_user and role<>'admin') then raise exception 'Identity already assigned'; end if;
 insert into public.profiles(id,role,display_name,email) select id,'admin',p_name,email from auth.users where id=p_user on conflict(id) do nothing;
 insert into public.audit_events(actor_id,action,entity_id) values(p_user,'bootstrap_administrator',p_user::text);
end $$;
grant execute on function public.bootstrap_administrator(uuid,text) to service_role;

create function public.finish_password_reset(p_actor uuid,p_user uuid,p_succeeded boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin' and is_active) then raise exception 'Admin required'; end if;
 insert into public.audit_events(actor_id,action,entity_id) values(p_actor,case when p_succeeded then 'password_reset_completed' else 'password_reset_failed' end,p_user::text);
end $$;
grant execute on function public.finish_password_reset(uuid,uuid,boolean) to service_role;

create function public.save_subject(p_id uuid,p_class text,p_name text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform app_private.require_staff(); perform 1 from public.school_state where id for update;
 if coalesce(length(trim(p_name)),0)=0 then raise exception 'Subject name required'; end if;
 if p_id is not null and (exists(select 1 from public.results where subject_id=p_id) or exists(select 1 from public.teacher_assignments where subject_id=p_id)) then raise exception 'A subject with results or teacher assignments is historical; create a new subject instead'; end if;
 insert into public.subjects(id,class_id,name) values(coalesce(p_id,gen_random_uuid()),p_class,p_name)
 on conflict(id) do update set class_id=excluded.class_id,name=excluded.name returning id into result;
 perform app_private.audit('save_subject',result::text,null,jsonb_build_object('class',p_class,'name',p_name)); perform app_private.bump(); return result;
end $$;
create function public.assign_teacher(p_teacher uuid,p_subject uuid,p_period uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 if (select status from public.academic_periods where id=p_period)='closed' then raise exception 'Cannot change a closed assignment'; end if;
 insert into public.teacher_assignments values(p_teacher,p_subject,p_period) on conflict do nothing;
 perform app_private.audit('assign_teacher',p_teacher::text,null,jsonb_build_object('subject',p_subject,'period',p_period)); perform app_private.bump();
end $$;
grant execute on function public.save_subject(uuid,text,text),public.assign_teacher(uuid,uuid,uuid) to authenticated;

create function public.billing_preview(p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.academic_periods; e public.student_enrollments; f public.class_fee_rates; weights jsonb; split jsonb;
 parent_total numeric:=0; sponsor_total numeric:=0; count_students integer:=0; unbilled integer:=0; reg numeric;
begin
 perform app_private.require_staff(true);
 select * into p from public.academic_periods where id=p_period;
 if not found then raise exception 'Period not found'; end if;
 for e in select * from public.student_enrollments where period_id=p_period and status='active' loop
   count_students:=count_students+1;
   if exists(select 1 from public.billing_snapshots where student_id=e.student_id and period_id=p_period) then continue; end if;
   unbilled:=unbilled+1;
   select * into f from public.class_fee_rates where period_id=p_period and class_id=e.class_id;
   if not found then raise exception 'Missing class fee'; end if;
   select coalesce(jsonb_object_agg(sponsor_id,weight),'{}') into weights from public.community_sponsor_rates where period_id=p_period and community_id=e.community_id;
   split:=app_private.split_tuition(f.tuition,f.parent_contribution,p.model,(select sponsorship_eligible from public.classes where id=e.class_id) and not e.repeating,e.jean,weights,e.parent_override);
   reg:=case when (select registered_before from public.students where id=e.student_id) or exists(select 1 from public.charges where student_id=e.student_id and category='registration') then 0 else p.registration_amount end;
   parent_total:=parent_total+(split->>'parent')::numeric+reg+f.graduation;
   sponsor_total:=sponsor_total+f.tuition-(split->>'parent')::numeric;
 end loop;
 return jsonb_build_object('enrolled',count_students,'unbilled',unbilled,'parent_charges',parent_total,'sponsor_commitments',sponsor_total,'configuration_version',p.config_version);
end $$;
grant execute on function public.billing_preview(uuid) to authenticated;

create function public.student_detail(p_student uuid,p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform app_private.require_staff();
 return (select to_jsonb(r) from app_private.register_rows(p_period) r where id=p_student);
end $$;
grant execute on function public.student_detail(uuid,uuid) to authenticated;

create function app_private.teaches_subject(p_subject uuid,p_period uuid) returns boolean language sql stable security definer set search_path='' as $$
 select app_private.role()='teacher' and exists(select 1 from public.teachers t join public.teacher_assignments a on a.teacher_id=t.id where t.profile_id=auth.uid() and t.is_active and a.subject_id=p_subject and a.period_id=p_period)
$$;
grant execute on function app_private.teaches_subject(uuid,uuid) to authenticated;
drop policy own_results on public.results;
create policy own_results on public.results for select to authenticated using((published and app_private.owns_student(student_id)) or app_private.teaches_subject(subject_id,period_id));
create policy own_teacher_assignment on public.teacher_assignments for select to authenticated using(exists(select 1 from public.teachers t where t.id=teacher_id and t.profile_id=auth.uid() and t.is_active));
create policy own_teacher on public.teachers for select to authenticated using(profile_id=auth.uid() and app_private.role()='teacher');

-- Defense in depth against project-specific default grants: internal helpers
-- must never be callable by a browser, even if Supabase defaults differ.
do $$ declare f record; begin
 for f in select p.oid::regprocedure signature,p.proname,n.nspname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='app_private' or (n.nspname='public' and p.proname in ('reserve_account','provisioned_auth_user','complete_account','audit_password_reset','finish_password_reset','bootstrap_administrator'))) loop
 execute format('revoke execute on function %s from public, anon, authenticated',f.signature);
 end loop;
end $$;
grant execute on function app_private.role(),app_private.owns_student(uuid),app_private.teaches_student(uuid,uuid),app_private.teaches_subject(uuid,uuid) to authenticated;
