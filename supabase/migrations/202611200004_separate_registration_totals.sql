-- Keep registration separate from current-term tuition + report card totals.
-- Existing receipts, charges, and all-inclusive balances remain unchanged.
create function app_private.student_fee_totals(p_student uuid,p_period uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 with chosen as (select period_order from public.academic_periods where id=p_period), amounts as (
   select c.category,c.period_id,c.amount+coalesce((select sum(a.delta) from public.charge_adjustments a where a.charge_id=c.id),0) expected,
     app_private.balance(c.id,chosen.period_order) outstanding
   from public.charges c join public.academic_periods p on p.id=c.period_id cross join chosen
   where c.student_id=p_student and c.payer_type='parent' and p.period_order<=chosen.period_order
 ) select jsonb_build_object(
   'schoolFeeTotal',coalesce(sum(expected) filter(where period_id=p_period and category in ('tuition','report_card')),0),
   'schoolFeePaid',coalesce(sum(expected-outstanding) filter(where period_id=p_period and category in ('tuition','report_card')),0),
   'schoolFeeDue',coalesce(sum(outstanding) filter(where period_id=p_period and category in ('tuition','report_card')),0),
   'registrationTotal',coalesce(sum(expected) filter(where category='registration'),0),
   'registrationCurrentDue',coalesce(sum(outstanding) filter(where period_id=p_period and category='registration'),0),
   'tuitionDue',coalesce(sum(outstanding) filter(where period_id=p_period and category='tuition'),0),
   'reportCardCurrentDue',coalesce(sum(outstanding) filter(where period_id=p_period and category='report_card'),0),
   'generalPaymentDue',coalesce(sum(outstanding) filter(where period_id=p_period and category<>'opening_debt'),0)
 ) from amounts
$$;
revoke all on function app_private.student_fee_totals(uuid,uuid) from public,anon,authenticated;

create or replace function public.student_register(p_period uuid,p_offset integer default 0,p_limit integer default 100,p_search text default '',p_class text default '',p_gender text default '',p_balance text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.require_staff();
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Choose an opened academic period'; end if;
 if p_offset<0 or p_limit<1 or p_limit>500 then raise exception 'Invalid page'; end if;
 with filtered as (
 select r.*,s.registration_due_marked as "registrationRequired",s.report_card_due_marked as "reportCardRequired",coalesce((select sum(app_private.balance(ch.id,(select period_order from public.academic_periods where id=p_period))) from public.charges ch join public.academic_periods cp on cp.id=ch.period_id where ch.student_id=s.id and ch.category='report_card' and cp.period_order<=(select period_order from public.academic_periods where id=p_period)),0) as "reportCardDue",e.repeating,e.jean
 from app_private.register_rows(p_period) r join public.students s on s.id=r.id join public.student_enrollments e on e.student_id=r.id and e.period_id=p_period
 where (p_search='' or concat_ws(' ',r.name,r."admissionNumber",r.community,r.comment) ilike '%'||p_search||'%')
 and (p_class='' or r."classId"=p_class) and (p_gender='' or r.gender=p_gender)
 and (p_balance='' or (p_balance='owing' and r."parentDue">0) or (p_balance='cleared' and r."parentDue"=0))
 ), page as (select f.* from filtered f join public.classes c on c.id=f."classId" order by c.sort_order,f.name,f.id offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from filtered),'records',coalesce(jsonb_agg((to_jsonb(page)-'sponsorDue')||app_private.student_fee_totals(page.id,p_period)),'[]')) into result from page;
 return result;
end $$;

create or replace function public.student_detail(p_student uuid,p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform app_private.require_staff();
 return (select (to_jsonb(r)-'sponsorDue')||app_private.student_fee_totals(r.id,p_period)||jsonb_build_object('registrationRequired',s.registration_due_marked,'reportCardRequired',s.report_card_due_marked,'reportCardDue',coalesce((select sum(app_private.balance(ch.id,(select period_order from public.academic_periods where id=p_period))) from public.charges ch join public.academic_periods cp on cp.id=ch.period_id where ch.student_id=s.id and ch.category='report_card' and cp.period_order<=(select period_order from public.academic_periods where id=p_period)),0),'repeating',e.repeating,'jean',e.jean)
 from app_private.register_rows(p_period) r join public.students s on s.id=r.id join public.student_enrollments e on e.student_id=r.id and e.period_id=p_period where r.id=p_student);
end $$;

create or replace function public.record_payment(p_request uuid,p_payer text,p_student uuid,p_sponsor text,p_amount numeric,p_date date,p_memo text default '',p_category text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare payload jsonb; existing public.receipts; active uuid; receipt uuid; outstanding numeric; remaining numeric:=p_amount; c record; allocation numeric;
begin
 perform app_private.require_staff(); select active_period_id into active from public.school_state where id for update;
 -- Keep the original date for an idempotent retry; new payments use school local time.
 if p_date is null then p_date:=coalesce((select received_on from public.receipts where request_id=p_request),(clock_timestamp() at time zone 'Africa/Lagos')::date); end if;
 if p_payer is distinct from 'parent' or p_student is null or p_sponsor is not null then raise exception 'Only student/parent fee payments are recorded'; end if;
 if p_category is not null and p_category not in ('registration','report_card','tuition','graduation','opening_debt','school_fees','old_debt') then raise exception 'Invalid payment category'; end if;
 if p_request is null then raise exception 'Payment request key is required'; end if;
 payload:=jsonb_build_object('payer',p_payer,'student',p_student,'sponsor',p_sponsor,'amount',p_amount,'date',p_date,'memo',p_memo);
 if p_category is not null then payload:=payload||jsonb_build_object('category',p_category); end if;
 select * into existing from public.receipts where request_id=p_request;
 if found then if existing.request_payload<>payload then raise exception 'Request key was used for a different payment'; end if; return existing.id; end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_date is null or p_date>(clock_timestamp() at time zone 'Africa/Lagos')::date then raise exception 'Invalid payment amount or date'; end if;
 select coalesce(sum(app_private.balance(id)),0) into outstanding from public.charges where payer_type='parent' and student_id=p_student and ((p_category is null and period_id=active and category<>'opening_debt') or (category=p_category and period_id=active) or (p_category='school_fees' and category in ('tuition','report_card') and period_id=active) or (p_category='old_debt' and (category='opening_debt' or (select period_order from public.academic_periods where id=period_id)<(select period_order from public.academic_periods where id=active))));
 if p_amount>outstanding then raise exception 'Payment exceeds outstanding balance (%)',outstanding; end if;
 insert into public.receipts(request_id,request_payload,payer_type,student_id,sponsor_id,posting_period_id,amount,received_on,memo,created_by)
 values(p_request,payload,p_payer,p_student,p_sponsor,active,p_amount,p_date,p_memo,auth.uid()) returning id into receipt;
 for c in select ch.id,app_private.balance(ch.id) due from public.charges ch join public.academic_periods p on p.id=ch.period_id
 where ch.payer_type='parent' and ch.student_id=p_student and ((p_category is null and ch.period_id=active and ch.category<>'opening_debt') or (ch.category=p_category and ch.period_id=active) or (p_category='school_fees' and ch.category in ('tuition','report_card') and ch.period_id=active) or (p_category='old_debt' and (ch.category='opening_debt' or p.period_order<(select period_order from public.academic_periods where id=active))))
 order by p.period_order,case ch.category when 'registration' then 0 when 'tuition' then 1 when 'report_card' then 2 when 'graduation' then 3 else -1 end,ch.created_at,ch.id loop
   allocation:=least(remaining,c.due);
   if allocation>0 then insert into public.payment_allocations values(receipt,c.id,allocation); remaining:=remaining-allocation; end if;
   exit when remaining=0;
 end loop;
 if remaining<>0 then raise exception 'Allocation failed to reconcile'; end if;
 perform app_private.audit('payment',receipt::text,null,payload); perform app_private.bump(); return receipt;
end $$;

select app_private.bump();

-- Preserve the staff identity when reversing a receipt.
create or replace function public.reverse_receipt(p_receipt uuid,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare active uuid;
begin
 perform app_private.require_staff(true); select active_period_id into active from public.school_state where id for update;
 if not exists(select 1 from public.receipts where id=p_receipt and payer_type='parent') then raise exception 'Only student fee receipts can be reversed'; end if;
 insert into public.receipt_reversals(receipt_id,posting_period_id,reason,actor_id) values(p_receipt,active,p_reason,auth.uid());
 perform app_private.audit('reverse_receipt',p_receipt::text,null,null,p_reason); perform app_private.bump();
end $$;
