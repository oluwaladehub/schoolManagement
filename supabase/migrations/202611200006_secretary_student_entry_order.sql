-- Preserve entry order independently of profile edits and class changes.
alter table public.students add column created_at timestamptz;
update public.students s set created_at=coalesce(
  (select min(a.created_at) from public.audit_events a where a.action='save_student' and a.entity_id=s.id::text),
  s.updated_at
);
alter table public.students alter column created_at set default clock_timestamp();
alter table public.students alter column created_at set not null;
create index students_entry_order on public.students(created_at desc,admission_number desc,id desc);

-- Secretary register is newest first; the admin register retains class ordering.
create or replace function public.secretary_student_register(p_period uuid,p_offset integer default 0,p_limit integer default 100,p_search text default '',p_class text default '',p_gender text default '',p_balance text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.require_staff();
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Choose an opened academic period'; end if;
 if p_offset<0 or p_limit<1 or p_limit>500 then raise exception 'Invalid page'; end if;
 with filtered as (
 select r.*,s.created_at as _added_at,s.registration_due_marked as "registrationRequired",s.report_card_due_marked as "reportCardRequired",coalesce((select sum(app_private.balance(ch.id,(select period_order from public.academic_periods where id=p_period))) from public.charges ch join public.academic_periods cp on cp.id=ch.period_id where ch.student_id=s.id and ch.category='report_card' and cp.period_order<=(select period_order from public.academic_periods where id=p_period)),0) as "reportCardDue",e.repeating,e.jean
 from app_private.register_rows(p_period) r join public.students s on s.id=r.id join public.student_enrollments e on e.student_id=r.id and e.period_id=p_period
 where (p_search='' or concat_ws(' ',r.name,r."admissionNumber",r.community,r.comment) ilike '%'||p_search||'%')
 and (p_class='' or r."classId"=p_class) and (p_gender='' or r.gender=p_gender)
 and (p_balance='' or (p_balance='owing' and r."parentDue">0) or (p_balance='cleared' and r."parentDue"=0))
 ), page as (select f.* from filtered f join public.classes c on c.id=f."classId" order by f._added_at desc,f."admissionNumber" desc,f.id desc offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from filtered),'records',coalesce(jsonb_agg((to_jsonb(page)-'sponsorDue'-'_added_at')||app_private.student_fee_totals(page.id,p_period) order by page._added_at desc,page."admissionNumber" desc,page.id desc),'[]')) into result from page;
 return result;
end $$;
revoke all on function public.secretary_student_register(uuid,integer,integer,text,text,text,text) from public,anon;
grant execute on function public.secretary_student_register(uuid,integer,integer,text,text,text,text) to authenticated;
select app_private.bump();
