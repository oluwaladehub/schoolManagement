-- Owner-requested scholarship matrix from Wesley Sponsorship Logic Specification.
-- Target project: tlgucfacobnjyzqkxiuw. Does not set tuition or approve fees.
begin;
set local lock_timeout='5s';
set local statement_timeout='15s';

do $$
declare target uuid;
begin
  perform 1 from public.school_state where id for update;
  select p.id into strict target from public.academic_periods p
    join public.school_state s on s.active_period_id=p.id
    where p.session='2026/2027' and p.term=1 and p.status='active' and p.approved_at is null;

  insert into public.community_sponsor_rates(period_id,community_id,sponsor_id,weight)
  select target,c.id,s.id,case
    when c.id='ikot-ebak' and s.id='auf' then 80
    when c.id='ikot-ebak' and s.id='eaf' then 10
    when c.id in ('ikot-esse','nto-nsek') and s.id='drf' then 80
    else 0 end
  from public.communities c cross join public.sponsors s where s.id<>'jean'
  on conflict(period_id,community_id,sponsor_id) do update set weight=excluded.weight;

  update public.classes set sponsorship_eligible=id not in ('pre-nursery','nursery-1');
  update public.academic_periods set config_version=config_version+1 where id=target;
  perform app_private.audit('scholarship_matrix',target::text,null,
    jsonb_build_object('source','Wesley Sponsorship Logic Specification','class_exclusions',jsonb_build_array('pre-nursery','nursery-1')),
    'Owner requested entering scholarship percentages; tuition and fee approval remain unchanged');
  perform app_private.bump();
end $$;

select c.name as community,
  max(r.weight) filter(where r.sponsor_id='auf') as auf,
  max(r.weight) filter(where r.sponsor_id='eaf') as eaf,
  max(r.weight) filter(where r.sponsor_id='drf') as drf
from public.community_sponsor_rates r join public.communities c on c.id=r.community_id
join public.school_state s on s.active_period_id=r.period_id
group by c.id,c.name order by c.name;
commit;
