-- Align the live school ledger with the supplied 2025/2026 Term 3 workbook.
-- RedT3_2526 Net Due excludes the separate graduation line. Sponsored classes
-- use Model B fixed parent contributions; community rules decide whether and
-- how the scholarship remainder is shared.

update public.classes set sponsorship_eligible=id not in ('pre-nursery','nursery-1');

insert into public.reference_fee_templates(class_id,term,tuition,parent_contribution,graduation)
select c.id,3,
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

do $$
declare
 active uuid;
 current_period public.academic_periods;
 row record;
 weights jsonb;
 split jsonb;
 eligible boolean;
 desired numeric;
begin
 select p.* into current_period
 from public.academic_periods p join public.school_state s on s.active_period_id=p.id;
 active:=current_period.id;

 if (current_period.session,current_period.term)<>('2025/2026',3) then
   if exists(select 1 from public.academic_periods where session='2025/2026' and term=3 and id<>active) then
     raise exception 'Cannot apply RedT3 correction: a separate 2025/2026 Term 3 period already exists';
   end if;
   update public.academic_periods
   set session='2025/2026',term=3,model='B',registration_amount=1000,config_version=config_version+1
   where id=active;
 else
   update public.academic_periods set model='B',registration_amount=1000,config_version=config_version+1 where id=active;
 end if;

 insert into public.class_fee_rates(period_id,class_id,tuition,parent_contribution,graduation)
 select active,class_id,tuition,parent_contribution,graduation
 from public.reference_fee_templates where term=3
 on conflict(period_id,class_id) do update set tuition=excluded.tuition,parent_contribution=excluded.parent_contribution,graduation=excluded.graduation;

 delete from public.community_sponsor_rates where period_id=active;
 insert into public.community_sponsor_rates(period_id,community_id,sponsor_id,weight) values
  (active,'ikot-ebak','auf',80),(active,'ikot-ebak','eaf',10),
  (active,'ikot-esse','drf',80),(active,'nto-nsek','drf',80);

 -- Correct existing active-student tuition charges without touching receipts.
 -- Increasing the charge preserves every allocation and exposes the corrected balance.
 for row in
   select ch.id charge_id,ch.amount current_amount,ch.snapshot_id,e.*,f.tuition,f.parent_contribution,f.graduation
   from public.charges ch
   join public.student_enrollments e on e.student_id=ch.student_id and e.period_id=ch.period_id
   join public.class_fee_rates f on f.period_id=e.period_id and f.class_id=e.class_id
   where ch.period_id=active and ch.payer_type='parent' and ch.category='tuition' and e.status='active'
 loop
   select c.sponsorship_eligible and not row.repeating into eligible from public.classes c where c.id=row.class_id;
   select coalesce(jsonb_object_agg(sponsor_id,weight),'{}') into weights
   from public.community_sponsor_rates where period_id=active and community_id=row.community_id;
   split:=app_private.split_tuition(row.tuition,row.parent_contribution,'B',eligible,row.jean,weights,row.parent_override);
   desired:=(split->>'parent')::numeric;

   if row.current_amount<>desired then
     insert into public.audit_events(action,entity_id,before_value,after_value,reason)
     values('red_t3_fee_correction',row.charge_id::text,jsonb_build_object('amount',row.current_amount),jsonb_build_object('amount',desired),'Aligned with RedT3_2526 Net Due');
     update public.charges set amount=desired where id=row.charge_id;
   end if;

   update public.billing_snapshots
   set configuration_version=(select config_version from public.academic_periods where id=active),
       details=details||jsonb_build_object('rates',jsonb_build_object('class_id',row.class_id,'tuition',row.tuition,'parent_contribution',row.parent_contribution,'graduation',0),'model','B','weights',weights,'allocation',split,'eligible',eligible,'source','RedT3_2526')
   where id=row.snapshot_id;
 end loop;

 perform app_private.bump();
end $$;

create or replace function public.student_fee_preview(p_class text,p_community text,p_repeating boolean default false,p_jean boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare active uuid; p public.academic_periods; f public.class_fee_rates; weights jsonb; split jsonb; eligible boolean;
begin
 perform app_private.require_staff();
 select active_period_id into active from public.school_state where id;
 select * into p from public.academic_periods where id=active;
 select * into f from public.class_fee_rates where period_id=active and class_id=p_class;
 if not found then raise exception 'Missing class fee configuration'; end if;
 if not exists(select 1 from public.communities where id=p_community) then raise exception 'Community not found'; end if;
 select sponsorship_eligible and not coalesce(p_repeating,false) into eligible from public.classes where id=p_class;
 select coalesce(jsonb_object_agg(sponsor_id,weight),'{}') into weights from public.community_sponsor_rates where period_id=active and community_id=p_community;
 split:=app_private.split_tuition(f.tuition,f.parent_contribution,p.model,eligible,coalesce(p_jean,false),weights,null);
 return jsonb_build_object(
  'period',active,'model',p.model,'tuition',f.tuition,'parentTuition',(split->>'parent')::numeric,
  'scholarship',f.tuition-(split->>'parent')::numeric,'registration',p.registration_amount,
  'eligible',eligible,'weights',weights
 );
end $$;
revoke all on function public.student_fee_preview(text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.student_fee_preview(text,text,boolean,boolean) to authenticated;

