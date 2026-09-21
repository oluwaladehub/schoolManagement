-- Registration is an explicit secretary marker. Student deletion removes the full student ledger.

alter table public.students add column if not exists registration_due_marked boolean not null default false;
update public.students s set registration_due_marked=true
where exists(select 1 from public.charges c where c.student_id=s.id and c.category='registration');
update public.students set registered_before=not registration_due_marked;

create or replace function public.save_student(p_id uuid,p_record jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare active uuid; result uuid; before_row public.students; e public.student_enrollments; billed boolean;
begin
 perform app_private.require_staff(); select active_period_id into active from public.school_state where id for update;
 if exists(select 1 from jsonb_object_keys(p_record) k where k not in ('admission_number','name','gender','age','class_id','community_id','guardian_id','status','comment','registration_due','registered_before','repeating','jean','parent_override','override_reason')) then raise exception 'Unknown or protected field'; end if;
 if app_private.role()<>'admin' and p_record ?| array['parent_override','override_reason'] then raise exception 'Only admin may change individual fee overrides' using errcode='42501'; end if;
 select * into before_row from public.students where id=p_id;
 if p_id is not null and not found then raise exception 'Student not found'; end if;
 select * into e from public.student_enrollments where student_id=p_id and period_id=active;
 if p_id is not null and (p_record ? 'admission_number' and p_record->>'admission_number'<>before_row.admission_number) then raise exception 'Admission identifier is permanent'; end if;
 billed:=exists(select 1 from public.billing_snapshots where student_id=p_id and period_id=active);
 if p_record ? 'parent_override' and (p_record->>'parent_override')::numeric<>round((p_record->>'parent_override')::numeric,2) then raise exception 'Use exact kobo amounts for overrides'; end if;
 if billed and p_record ?| array['parent_override','override_reason'] then raise exception 'Billed fee overrides are frozen; use audited charge corrections'; end if;
 insert into public.students(id,admission_number,name,gender,age,class_id,community_id,guardian_id,status,registered_before,registration_due_marked,comment)
 values(coalesce(p_id,gen_random_uuid()),coalesce(p_record->>'admission_number',before_row.admission_number),coalesce(p_record->>'name',before_row.name),coalesce(p_record->>'gender',before_row.gender),
 coalesce((p_record->>'age')::int,before_row.age),coalesce(p_record->>'class_id',before_row.class_id),coalesce(p_record->>'community_id',before_row.community_id),
 case when p_record ? 'guardian_id' then (p_record->>'guardian_id')::uuid else before_row.guardian_id end,coalesce(p_record->>'status',before_row.status,'active'),
 case when p_record ? 'registration_due' then not (p_record->>'registration_due')::boolean else coalesce((p_record->>'registered_before')::boolean,before_row.registered_before,true) end,
 case when p_record ? 'registration_due' then (p_record->>'registration_due')::boolean else coalesce(before_row.registration_due_marked,false) end,coalesce(p_record->>'comment',before_row.comment,''))
 on conflict(id) do update set name=excluded.name,gender=excluded.gender,age=excluded.age,class_id=excluded.class_id,community_id=excluded.community_id,guardian_id=excluded.guardian_id,status=excluded.status,registered_before=excluded.registered_before,registration_due_marked=excluded.registration_due_marked,comment=excluded.comment,updated_at=now() returning id into result;
 insert into public.student_enrollments(student_id,period_id,class_id,community_id,age,status,repeating,jean,parent_override,override_reason)
 select result,active,s.class_id,s.community_id,s.age,s.status,coalesce((p_record->>'repeating')::boolean,e.repeating,false),coalesce((p_record->>'jean')::boolean,e.jean,false),
 case when p_record ? 'parent_override' then (p_record->>'parent_override')::numeric else e.parent_override end,coalesce(p_record->>'override_reason',e.override_reason)
 from public.students s where id=result
 on conflict(student_id,period_id) do update set class_id=excluded.class_id,community_id=excluded.community_id,age=excluded.age,status=excluded.status,repeating=excluded.repeating,jean=excluded.jean,parent_override=excluded.parent_override,override_reason=excluded.override_reason;
 if not billed then
   perform app_private.split_tuition(f.tuition,f.parent_contribution,p.model,c.sponsorship_eligible and not en.repeating,en.jean,
     coalesce((select jsonb_object_agg(sponsor_id,weight) from public.community_sponsor_rates where period_id=active and community_id=en.community_id),'{}'),en.parent_override)
   from public.student_enrollments en join public.classes c on c.id=en.class_id join public.class_fee_rates f on f.class_id=en.class_id and f.period_id=en.period_id join public.academic_periods p on p.id=en.period_id
   where en.student_id=result and en.period_id=active and en.status='active';
 end if;
 if p_record ? 'registration_due' and not (p_record->>'registration_due')::boolean then
   delete from public.charges c where c.student_id=result and c.category='registration'
   and not exists(select 1 from public.payment_allocations a where a.charge_id=c.id)
   and not exists(select 1 from public.charge_adjustments a where a.charge_id=c.id);
 elsif p_record ? 'registration_due' and (p_record->>'registration_due')::boolean and billed
   and not exists(select 1 from public.charges where student_id=result and category='registration') then
   insert into public.charges(student_id,period_id,snapshot_id,payer_type,category,amount)
   select result,active,b.id,'parent','registration',p.registration_amount from public.billing_snapshots b join public.academic_periods p on p.id=b.period_id where b.student_id=result and b.period_id=active;
 end if;
 if (select approved_at is not null from public.academic_periods where id=active) then perform app_private.bill_student(result,active); end if;
 perform app_private.audit('save_student',result::text,to_jsonb(before_row),p_record,p_record->>'override_reason'); perform app_private.bump(); return result;
end $$;

create or replace function public.student_register(p_period uuid,p_offset integer default 0,p_limit integer default 100,p_search text default '',p_class text default '',p_gender text default '',p_balance text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform app_private.require_staff();
 if not exists(select 1 from public.academic_periods where id=p_period and status<>'draft') then raise exception 'Choose an opened academic period'; end if;
 if p_offset<0 or p_limit<1 or p_limit>500 then raise exception 'Invalid page'; end if;
 with filtered as (
 select r.*,s.registration_due_marked as "registrationRequired",e.repeating,e.jean
 from app_private.register_rows(p_period) r join public.students s on s.id=r.id join public.student_enrollments e on e.student_id=r.id and e.period_id=p_period
 where (p_search='' or concat_ws(' ',r.name,r."admissionNumber",r.community,r.comment) ilike '%'||p_search||'%')
 and (p_class='' or r."classId"=p_class) and (p_gender='' or r.gender=p_gender)
 and (p_balance='' or (p_balance='owing' and r."parentDue">0) or (p_balance='cleared' and r."parentDue"=0))
 ), page as (select f.* from filtered f join public.classes c on c.id=f."classId" order by c.sort_order,f.name,f.id offset p_offset limit p_limit)
 select jsonb_build_object('total',(select count(*) from filtered),'records',coalesce(jsonb_agg(to_jsonb(page)-'sponsorDue'),'[]')) into result from page;
 return result;
end $$;

create or replace function public.student_detail(p_student uuid,p_period uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform app_private.require_staff();
 return (select (to_jsonb(r)-'sponsorDue')||jsonb_build_object('registrationRequired',s.registration_due_marked,'repeating',e.repeating,'jean',e.jean)
 from app_private.register_rows(p_period) r join public.students s on s.id=r.id join public.student_enrollments e on e.student_id=r.id and e.period_id=p_period where r.id=p_student);
end $$;

create or replace function public.delete_student(p_student uuid) returns void
language plpgsql security definer set search_path='' as $$
declare student_row public.students; guardian uuid; login_profile uuid;
begin
 perform app_private.require_staff(); perform 1 from public.school_state where id for update;
 select * into student_row from public.students where id=p_student for update;
 if not found then raise exception 'Student not found'; end if;
 guardian:=student_row.guardian_id; login_profile:=student_row.profile_id;
 perform app_private.audit('delete_student',p_student::text,to_jsonb(student_row),null,'Permanent deletion requested by staff');
 delete from public.receipt_reversals where receipt_id in (select id from public.receipts where student_id=p_student);
 delete from public.payment_allocations where receipt_id in (select id from public.receipts where student_id=p_student) or charge_id in (select id from public.charges where student_id=p_student);
 delete from public.charge_adjustments where charge_id in (select id from public.charges where student_id=p_student);
 delete from public.receipts where student_id=p_student;
 delete from public.charges where student_id=p_student;
 delete from public.billing_snapshots where student_id=p_student;
 delete from public.results where student_id=p_student;
 delete from public.student_enrollments where student_id=p_student;
 delete from public.account_provisioning where (role='student' and subject_id=p_student) or profile_id=login_profile;
 delete from public.students where id=p_student;
 delete from public.guardians where id=guardian and not exists(select 1 from public.students where guardian_id=guardian);
 if login_profile is not null then
   delete from public.profiles where id=login_profile and role='student';
   delete from auth.users where id=login_profile;
 end if;
 perform app_private.bump();
end $$;
revoke all on function public.delete_student(uuid) from public,anon,authenticated;
grant execute on function public.delete_student(uuid) to authenticated;

select app_private.bump();
