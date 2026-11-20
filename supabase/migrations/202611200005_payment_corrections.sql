-- Correct receipt amounts atomically, preserving the original receipt and audit.
create table public.payment_corrections (
  request_id uuid primary key,
  receipt_id uuid not null unique references public.receipts(id) on delete cascade,
  replacement_receipt_id uuid references public.receipts(id) on delete set null,
  original_amount numeric(14,2) not null,
  corrected_amount numeric(14,2) not null check(corrected_amount>=0),
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.payment_corrections enable row level security;
revoke all on public.payment_corrections from public,anon,authenticated;
grant all on public.payment_corrections to service_role;

create function app_private.receipt_payment_category(p_receipt uuid) returns text
language sql stable security definer set search_path='' as $$
 select coalesce(nullif(r.request_payload->>'category',''),(
   select case
     when bool_and(c.category='opening_debt' or cp.period_order<rp.period_order) then 'old_debt'
     when count(distinct c.category)=1 then min(c.category)
     else null end
   from public.payment_allocations a join public.charges c on c.id=a.charge_id
   join public.academic_periods cp on cp.id=c.period_id
   join public.academic_periods rp on rp.id=r.posting_period_id
   where a.receipt_id=r.id
 )) from public.receipts r where r.id=p_receipt
$$;
revoke all on function app_private.receipt_payment_category(uuid) from public,anon,authenticated;

create function public.student_payment_receipts(p_student uuid,p_period uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform app_private.require_staff();
  return (select coalesce(jsonb_agg(to_jsonb(rows) order by rows.created_at desc,rows.id desc),'[]') from (
    select r.id,r.amount,r.created_at,
      app_private.receipt_payment_category(r.id) as category,
      case when v.receipt_id is null then 'completed' else 'reversed' end as status,
      v.receipt_id is null and r.posting_period_id=(select active_period_id from public.school_state)
        and (app_private.role()='admin' or r.created_by=auth.uid())
        and app_private.receipt_payment_category(r.id) in ('registration','tuition','report_card','old_debt','opening_debt') as can_edit
    from public.receipts r left join public.receipt_reversals v on v.receipt_id=r.id
    where r.student_id=p_student and r.posting_period_id=p_period and r.payer_type='parent'
    order by r.created_at desc,r.id desc limit 50
  ) rows);
end $$;
revoke all on function public.student_payment_receipts(uuid,uuid) from public,anon;
grant execute on function public.student_payment_receipts(uuid,uuid) to authenticated;

create function public.correct_student_payment(p_request uuid,p_receipt uuid,p_expected numeric,p_amount numeric) returns jsonb
language plpgsql security definer set search_path='' as $$
declare original public.receipts; existing public.payment_corrections; active uuid; category text;
 replacement uuid; reason text;
begin
  perform app_private.require_staff();
  select active_period_id into active from public.school_state where id for update;
  select * into original from public.receipts where id=p_receipt for update;
  if not found or original.payer_type<>'parent' then raise exception 'Payment not found'; end if;
  if app_private.role()<>'admin' and original.created_by<>auth.uid() then
    raise exception 'Only an administrator can correct another staff member''s payment' using errcode='42501';
  end if;
  if p_request is null then raise exception 'Correction request key is required'; end if;
  select * into existing from public.payment_corrections where request_id=p_request;
  if found then
    if existing.receipt_id<>p_receipt or existing.original_amount is distinct from p_expected or existing.corrected_amount is distinct from p_amount then
      raise exception 'Correction request key already used with different values';
    end if;
    return jsonb_build_object('replacement_receipt_id',existing.replacement_receipt_id);
  end if;
  if original.posting_period_id<>active then raise exception 'Only current-term payments can be edited. Ask an administrator to review historical receipts.'; end if;
  if original.amount is distinct from p_expected or exists(select 1 from public.receipt_reversals where receipt_id=p_receipt) then
    raise exception 'This payment has changed. Refresh its history before editing.';
  end if;
  if p_amount is null or p_amount<0 or p_amount<>round(p_amount,2) then raise exception 'Enter zero or a positive amount in exact kobo'; end if;
  if p_amount=original.amount then raise exception 'Enter a different amount, or cancel the edit'; end if;
  category:=app_private.receipt_payment_category(p_receipt);
  if category is null or category not in ('registration','tuition','report_card','old_debt','opening_debt') then
    raise exception 'This receipt covers several fee types. An administrator must reverse it before recording the correct payments.';
  end if;
  reason:=format('Corrected mistaken payment from %s to %s',original.amount,p_amount);
  insert into public.receipt_reversals(receipt_id,posting_period_id,reason,actor_id)
  values(p_receipt,active,reason,auth.uid());
  if p_amount>0 then
    replacement:=public.record_payment(p_request,'parent',original.student_id,null,p_amount,null,'',category);
  end if;
  insert into public.payment_corrections(request_id,receipt_id,replacement_receipt_id,original_amount,corrected_amount,actor_id)
  values(p_request,p_receipt,replacement,original.amount,p_amount,auth.uid());
  perform app_private.audit('correct_payment',p_receipt::text,jsonb_build_object('amount',original.amount),
    jsonb_build_object('amount',p_amount,'replacement_receipt_id',replacement),reason);
  perform app_private.bump();
  return jsonb_build_object('replacement_receipt_id',replacement);
end $$;
revoke all on function public.correct_student_payment(uuid,uuid,numeric,numeric) from public,anon;
grant execute on function public.correct_student_payment(uuid,uuid,numeric,numeric) to authenticated;
