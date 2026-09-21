-- The school starts in 2026/2027 Term 1. RedT3_2526 supplies the opening
-- fee baseline only; it must not change the active academic-period label.
do $$
declare active uuid; current_period public.academic_periods;
begin
 select p.* into current_period from public.academic_periods p join public.school_state s on s.active_period_id=p.id;
 active:=current_period.id;
 if exists(select 1 from public.academic_periods where session='2026/2027' and term=1 and id<>active) then
   raise exception 'Cannot restore 2026/2027 Term 1: a separate period already exists';
 end if;
 update public.academic_periods
 set session='2026/2027',term=1,model='B',registration_amount=1000,config_version=config_version+1
 where id=active;
 perform app_private.bump();
end $$;

-- Preserve the RedT3 opening fee baseline under the correct Term 1 label.
insert into public.reference_fee_templates(class_id,term,tuition,parent_contribution,graduation)
select c.id,1,
 case
  when c.id in ('pre-nursery','nursery-1') then 6950
  when c.id='nursery-2' then 9945
  when c.id in ('basic-1','basic-1-b','basic-2','basic-2-b','basic-3') then 9620
  when c.id in ('basic-4','basic-4-b','basic-5','basic-6') then 10610
 end,
 case
  when c.id in ('pre-nursery','nursery-1') then 6950
  when c.id='nursery-2' then 5550
  when c.id in ('basic-1','basic-1-b','basic-2','basic-2-b','basic-3') then 5400
  when c.id in ('basic-4','basic-4-b','basic-5','basic-6') then 5850
 end,
 0
from public.classes c
where c.id in ('pre-nursery','nursery-1','nursery-2','basic-1','basic-1-b','basic-2','basic-2-b','basic-3','basic-4','basic-4-b','basic-5','basic-6')
on conflict(class_id,term) do update set tuition=excluded.tuition,parent_contribution=excluded.parent_contribution,graduation=excluded.graduation;

