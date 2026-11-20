-- Check administrator access and load context in one authenticated request.
create function public.admin_school_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform app_private.require_staff(true);
  return public.school_context();
end $$;
revoke all on function public.admin_school_context() from public,anon;
grant execute on function public.admin_school_context() to authenticated;
