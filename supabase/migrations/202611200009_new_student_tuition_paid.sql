-- Create the student and optional full tuition receipt in one transaction.
create table public.student_creation_requests (
 request_id uuid primary key,
 student_id uuid not null unique references public.students(id) on delete cascade,
 actor_id uuid references public.profiles(id) on delete set null,
 payload jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.student_creation_requests enable row level security;
revoke all on public.student_creation_requests from public,anon,authenticated;
grant all on public.student_creation_requests to service_role;

drop function public.save_student_auto_with_opening_debt(jsonb,numeric);
create or replace function public.save_student_auto_with_opening_debt(
  p_record jsonb,
  p_opening_debt numeric default 0,
  p_tuition_paid boolean default false,
  p_request uuid default null
) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_student uuid; active uuid; snapshot uuid; tuition_due numeric; payload jsonb; existing public.student_creation_requests;
begin
  perform app_private.require_staff();
  if p_opening_debt is null or p_opening_debt < 0 or p_opening_debt <> round(p_opening_debt,2) then
    raise exception 'Old debt must be zero or a positive amount using exact kobo';
  end if;
  perform 1 from public.school_state where id for update;
  if p_tuition_paid is null then raise exception 'Choose whether tuition is fully paid'; end if;
  payload:=jsonb_build_object('record',p_record,'opening_debt',p_opening_debt,'tuition_paid',p_tuition_paid);
  if p_request is not null then
    select * into existing from public.student_creation_requests where request_id=p_request;
    if found then
      if existing.actor_id is distinct from auth.uid() then raise exception 'This admission request belongs to another staff member' using errcode='42501'; end if;
      if existing.payload<>payload then raise exception 'This admission request was already saved with different details. Refresh the student list before retrying.'; end if;
      return existing.student_id;
    end if;
  end if;
  v_student:=public.save_student_auto(p_record);
  if p_opening_debt>0 then
    select active_period_id into active from public.school_state where id;
    select b.id into snapshot from public.billing_snapshots b where b.student_id=v_student and b.period_id=active;
    if snapshot is null then raise exception 'Student billing was not created'; end if;
    insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount)
    values(v_student,active,snapshot,'parent','opening_debt',p_opening_debt);
    perform app_private.audit('opening_debt',v_student::text,null,
      jsonb_build_object('amount',p_opening_debt,'period',active),'Imported from the previous school records');
    perform app_private.bump();
  end if;
  if p_tuition_paid then
    select active_period_id into active from public.school_state where id;
    if not exists(select 1 from public.billing_snapshots where student_id=v_student and period_id=active) then
      raise exception 'Approve the fee schedule and choose an active student before marking tuition fully paid';
    end if;
    select coalesce(sum(app_private.balance(c.id)),0) into tuition_due from public.charges c
    where c.student_id=v_student and c.period_id=active and c.payer_type='parent' and c.category='tuition';
    if tuition_due>0 then
      perform public.record_payment(coalesce(p_request,gen_random_uuid()),'parent',v_student,null,tuition_due,null,'','tuition');
    end if;
    perform app_private.audit('new_student_tuition_paid',v_student::text,null,
      jsonb_build_object('amount',tuition_due,'period',active),'Staff ticked tuition fully paid during admission');
  end if;
  if p_request is not null then
    insert into public.student_creation_requests(request_id,student_id,actor_id,payload)
    values(p_request,v_student,auth.uid(),payload);
  end if;
  return v_student;
end $$;

revoke all on function public.save_student_auto_with_opening_debt(jsonb,numeric,boolean,uuid) from public,anon;
grant execute on function public.save_student_auto_with_opening_debt(jsonb,numeric,boolean,uuid) to authenticated;
