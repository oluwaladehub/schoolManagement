-- Administrators can permanently remove a staff member and their access records.
create or replace function public.delete_staff(p_staff uuid) returns void
language plpgsql security definer set search_path='' as $$
declare staff_row public.teachers; login_profile uuid;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 select * into staff_row from public.teachers where id=p_staff for update;
 if not found then raise exception 'Staff member not found'; end if;
 login_profile:=staff_row.profile_id;
 perform app_private.audit('delete_staff',p_staff::text,to_jsonb(staff_row),null,'Permanent deletion requested by admin');
 update public.class_period_settings set lead_teacher_id=null,updated_at=clock_timestamp() where lead_teacher_id=p_staff;
 delete from public.teacher_assignments where teacher_id=p_staff;
 delete from public.account_provisioning where (role='teacher' and subject_id=p_staff) or profile_id=login_profile;
 delete from public.teachers where id=p_staff;
 if login_profile is not null then
   delete from public.profiles where id=login_profile and role='teacher';
   delete from auth.users where id=login_profile;
 end if;
 perform app_private.bump();
end $$;
revoke all on function public.delete_staff(uuid) from public,anon,authenticated;
grant execute on function public.delete_staff(uuid) to authenticated;

select app_private.bump();
