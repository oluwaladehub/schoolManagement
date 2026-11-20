begin;
do $$
declare admin_id uuid; result jsonb;
begin
 select id into admin_id from public.profiles where role='admin' and is_active limit 1;
 if admin_id is null then raise exception 'No active admin available for test'; end if;
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 result:=public.admin_school_context();
 if result->'state'->>'active_period_id' is null then raise exception 'Missing administrator context'; end if;
 update public.profiles set role='secretary' where id=admin_id;
 begin
   perform public.admin_school_context();
   raise exception 'Test failed: non-admin was allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
select 'passed' as administrator_context_access_tests;
rollback;
