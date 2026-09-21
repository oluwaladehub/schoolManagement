-- Only the server-side Edge Function can execute provisioning internals.
create function public.reserve_account(p_actor uuid,p_role text,p_subject uuid,p_identifier text,p_name text) returns public.account_provisioning
language plpgsql security definer set search_path='' as $$
declare result public.account_provisioning; identifier text; label text; email text;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin' and is_active) then raise exception 'Admin required' using errcode='42501'; end if;
 perform 1 from public.school_state where id for update;
 if p_role='student' then
   select admission_number,name into identifier,label from public.students where id=p_subject and profile_id is null;
   if not found and not exists(select 1 from public.account_provisioning where role=p_role and subject_id=p_subject) then raise exception 'Student missing or already linked'; end if;
   email:='student.'||lower(identifier)||'@login.wesley.invalid';
 elsif p_role='teacher' then
   if p_identifier !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Use a unique international phone number, for example +234…'; end if;
   select name into label from public.teachers where id=p_subject;
   if not found then raise exception 'Teacher not found'; end if;
   identifier:=p_identifier; email:='teacher.'||substring(identifier from 2)||'@login.wesley.invalid';
 elsif p_role='secretary' then
   if p_subject is not null or p_identifier !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or coalesce(length(trim(p_name)),0)=0 then raise exception 'Secretary requires email and name'; end if;
   identifier:=lower(trim(p_identifier)); email:=identifier; label:=trim(p_name);
 else raise exception 'Unsupported role'; end if;
 select * into result from public.account_provisioning where (role=p_role and subject_id=p_subject) or login_identifier=identifier;
 if found then
   if result.role<>p_role or result.subject_id is distinct from p_subject then raise exception 'Identifier belongs to another account'; end if;
   return result;
 end if;
 insert into public.account_provisioning(role,subject_id,login_identifier,auth_email,display_name,created_by) values(p_role,p_subject,identifier,email,label,p_actor) returning * into result;
 insert into public.audit_events(actor_id,action,entity_id) values(p_actor,'reserve_account',result.id::text);
 return result;
end $$;

create function public.provisioned_auth_user(p_reservation uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',u.id,'matches',u.raw_app_meta_data->>'provisioning_id'=r.id::text)
 from public.account_provisioning r join auth.users u on lower(u.email)=r.auth_email where r.id=p_reservation
$$;

create function public.complete_account(p_actor uuid,p_reservation uuid,p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
declare r public.account_provisioning;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin' and is_active) then raise exception 'Admin required' using errcode='42501'; end if;
 perform 1 from public.school_state where id for update;
 select * into r from public.account_provisioning where id=p_reservation for update;
 if not found then raise exception 'Reservation missing'; end if;
 if r.profile_id is not null then if r.profile_id<>p_user then raise exception 'Account already linked'; end if; return; end if;
 if not exists(select 1 from auth.users where id=p_user and lower(email)=r.auth_email and raw_app_meta_data->>'provisioning_id'=r.id::text) then raise exception 'Auth identity does not match reservation'; end if;
 if exists(select 1 from public.profiles where id=p_user) then raise exception 'Identity already has a profile'; end if;
 insert into public.profiles(id,role,display_name,email) values(p_user,r.role,r.display_name,r.auth_email);
 if r.role='student' then
   if exists(select 1 from public.students where id=r.subject_id and profile_id is not null) then raise exception 'Student is already linked'; end if;
   update public.students set profile_id=p_user where id=r.subject_id;
 elsif r.role='teacher' then
   if exists(select 1 from public.teachers where id=r.subject_id and profile_id is not null) then raise exception 'Teacher is already linked'; end if;
   update public.teachers set profile_id=p_user where id=r.subject_id;
 end if;
 update public.account_provisioning set profile_id=p_user where id=r.id;
 insert into public.audit_events(actor_id,action,entity_id,after_value) values(p_actor,'create_account',p_user::text,jsonb_build_object('role',r.role,'reservation',r.id));
 perform app_private.bump();
end $$;

create function public.audit_password_reset(p_actor uuid,p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin' and is_active) then raise exception 'Admin required'; end if;
 insert into public.audit_events(actor_id,action,entity_id) values(p_actor,'password_reset_requested',p_user::text);
end $$;
grant execute on function public.reserve_account(uuid,text,uuid,text,text),public.provisioned_auth_user(uuid),public.complete_account(uuid,uuid,uuid),public.audit_password_reset(uuid,uuid) to service_role;

create function public.set_account_active(p_user uuid,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 if p_user=auth.uid() and not p_active then raise exception 'Cannot deactivate your own admin account'; end if;
 if not p_active and (select role from public.profiles where id=p_user)='admin' and (select count(*) from public.profiles where role='admin' and is_active)<=1 then raise exception 'Keep at least one active admin'; end if;
 update public.profiles set is_active=p_active where id=p_user;
 if not found then raise exception 'Account not found'; end if;
 perform app_private.audit('account_status',p_user::text,null,jsonb_build_object('active',p_active)); perform app_private.bump();
end $$;
grant execute on function public.set_account_active(uuid,boolean) to authenticated;
