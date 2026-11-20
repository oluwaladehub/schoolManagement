begin;
do $$
declare active uuid;
begin
 select active_period_id into active from public.school_state where id;
 if (select name from public.classes where id='basic-3')<>'Basic 3 A' then raise exception 'A arm missing'; end if;
 if (select name from public.classes where id='basic-3-b')<>'Basic 3 B' then raise exception 'B arm missing'; end if;
 if (select next_class_id from public.classes where id='basic-2-b')<>'basic-3-b'
   or (select next_class_id from public.classes where id='basic-3-b')<>'basic-4-b' then raise exception 'B promotion path incorrect'; end if;
 if (select count(*) from public.subjects where class_id='basic-3-b')<>
   (select count(*) from public.subjects s where class_id='basic-3' and app_private.subject_in_period(s.id,active)) then raise exception 'Subject copy incomplete'; end if;
 if exists(select 1 from public.class_fee_rates a join public.academic_periods p on p.id=a.period_id
   left join public.class_fee_rates b on b.period_id=a.period_id and b.class_id='basic-3-b'
   where a.class_id='basic-3' and p.status in ('active','draft') and
     (b.class_id is null or (a.tuition,a.parent_contribution,a.graduation) is distinct from (b.tuition,b.parent_contribution,b.graduation))) then
   raise exception 'Fee copy mismatch';
 end if;
end $$;
select 'passed' as basic3_arm_checks;
rollback;
