-- Keep the existing Basic 3 identifier and records as the A arm.
update public.classes set name='Basic 3 A' where id='basic-3';

insert into public.classes(id,name,sort_order,next_class_id,sponsorship_eligible)
select 'basic-3-b','Basic 3 B',51,'basic-4-b',sponsorship_eligible
from public.classes where id='basic-3';

-- Preserve the same arm when students are promoted.
update public.classes set next_class_id='basic-3' where id='basic-2';
update public.classes set next_class_id='basic-3-b' where id='basic-2-b';
update public.classes set next_class_id='basic-4' where id='basic-3';

-- Copy only existing fee amounts; do not invent or approve a fee schedule.
insert into public.reference_fee_templates(class_id,term,tuition,parent_contribution,graduation)
select 'basic-3-b',term,tuition,parent_contribution,graduation
from public.reference_fee_templates where class_id='basic-3';

insert into public.class_fee_rates(period_id,class_id,tuition,parent_contribution,graduation)
select f.period_id,'basic-3-b',f.tuition,f.parent_contribution,f.graduation
from public.class_fee_rates f join public.academic_periods p on p.id=f.period_id
where f.class_id='basic-3' and p.status in ('active','draft');

insert into public.class_period_settings(class_id,period_id,capacity,lead_teacher_id)
select 'basic-3-b',s.period_id,s.capacity,null
from public.class_period_settings s join public.academic_periods p on p.id=s.period_id
where s.class_id='basic-3' and p.status in ('active','draft');

-- Start B with the current Basic 3 subjects. Assign its teachers separately.
insert into public.subjects(name,class_id,introduced_period_id)
select source.name,'basic-3-b',state.active_period_id
from public.subjects source cross join public.school_state state
where source.class_id='basic-3' and app_private.subject_in_period(source.id,state.active_period_id);

update public.academic_periods set config_version=config_version+1
where status in ('active','draft');

select app_private.audit('split_class','basic-3',jsonb_build_object('name','Basic 3'),
  jsonb_build_object('arms',jsonb_build_array('Basic 3 A','Basic 3 B')),
  'Owner requested Basic 3 A and B; existing records retained in A');
select app_private.bump();
