-- Only Basic 1, Basic 2 and Basic 4 have A/B class arms.
-- Existing pupils in those classes remain in the A arm.

update public.classes set next_class_id=null;
update public.classes set sort_order=sort_order+100;

update public.classes set name='Basic 1 A',sort_order=30 where id='basic-1';
update public.classes set name='Basic 2 A',sort_order=40 where id='basic-2';
update public.classes set name='Basic 4 A',sort_order=60 where id='basic-4';
update public.classes set sort_order=case id
  when 'pre-nursery' then 0
  when 'nursery-1' then 10
  when 'nursery-2' then 20
  when 'basic-3' then 50
  when 'basic-5' then 70
  when 'basic-6' then 80
  else sort_order
end;

insert into public.classes(id,name,sort_order,next_class_id,sponsorship_eligible) values
 ('basic-1-b','Basic 1 B',31,null,true),
 ('basic-2-b','Basic 2 B',41,null,true),
 ('basic-4-b','Basic 4 B',61,null,true)
on conflict(id) do update set name=excluded.name,sort_order=excluded.sort_order,sponsorship_eligible=excluded.sponsorship_eligible;

update public.classes set next_class_id=case id
  when 'pre-nursery' then 'nursery-1'
  when 'nursery-1' then 'nursery-2'
  when 'nursery-2' then 'basic-1'
  when 'basic-1' then 'basic-2'
  when 'basic-1-b' then 'basic-2-b'
  when 'basic-2' then 'basic-3'
  when 'basic-2-b' then 'basic-3'
  when 'basic-3' then 'basic-4'
  when 'basic-4' then 'basic-5'
  when 'basic-4-b' then 'basic-5'
  when 'basic-5' then 'basic-6'
  else null
end;

insert into public.reference_fee_templates(class_id,term,tuition,parent_contribution,graduation)
select arm.id,source.term,source.tuition,source.parent_contribution,source.graduation
from (values ('basic-1-b','basic-1'),('basic-2-b','basic-2'),('basic-4-b','basic-4')) arm(id,source_id)
join public.reference_fee_templates source on source.class_id=arm.source_id
on conflict(class_id,term) do update set tuition=excluded.tuition,parent_contribution=excluded.parent_contribution,graduation=excluded.graduation;

insert into public.class_fee_rates(period_id,class_id,tuition,parent_contribution,graduation)
select source.period_id,arm.id,source.tuition,source.parent_contribution,source.graduation
from (values ('basic-1-b','basic-1'),('basic-2-b','basic-2'),('basic-4-b','basic-4')) arm(id,source_id)
join public.class_fee_rates source on source.class_id=arm.source_id
on conflict(period_id,class_id) do update set tuition=excluded.tuition,parent_contribution=excluded.parent_contribution,graduation=excluded.graduation;

insert into public.class_period_settings(class_id,period_id,capacity,lead_teacher_id)
select arm.id,source.period_id,source.capacity,null
from (values ('basic-1-b','basic-1'),('basic-2-b','basic-2'),('basic-4-b','basic-4')) arm(id,source_id)
join public.class_period_settings source on source.class_id=arm.source_id
on conflict(class_id,period_id) do nothing;

insert into public.subjects(name,class_id,introduced_period_id,retired_period_id)
select source.name,arm.id,source.introduced_period_id,source.retired_period_id
from (values ('basic-1-b','basic-1'),('basic-2-b','basic-2'),('basic-4-b','basic-4')) arm(id,source_id)
join public.subjects source on source.class_id=arm.source_id
where not exists(select 1 from public.subjects existing where existing.class_id=arm.id and lower(trim(existing.name))=lower(trim(source.name)));

select app_private.bump();
