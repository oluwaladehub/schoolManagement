-- Shared operational API for BOTH portals. No duplicated secretary tables.
create function public.save_guardian(p_id uuid,p_name text,p_phones text[],p_email text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid; before_row jsonb;
begin
 perform app_private.require_staff(); perform 1 from public.school_state where id for update;
 select to_jsonb(g) into before_row from public.guardians g where id=p_id;
 if p_id is not null and before_row is null then raise exception 'Guardian not found'; end if;
 insert into public.guardians(id,name,phone_numbers,email) values(coalesce(p_id,gen_random_uuid()),p_name,p_phones,p_email)
 on conflict(id) do update set name=excluded.name,phone_numbers=excluded.phone_numbers,email=excluded.email,updated_at=now() returning id into result;
 perform app_private.audit('save_guardian',result::text,before_row,jsonb_build_object('name',p_name,'phones',p_phones,'email',p_email)); perform app_private.bump(); return result;
end $$;
create function public.save_teacher(p_id uuid,p_name text,p_phones text[],p_email text,p_active boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid; before_row jsonb;
begin
 perform app_private.require_staff(); perform 1 from public.school_state where id for update;
 select to_jsonb(t) into before_row from public.teachers t where id=p_id;
 if p_id is not null and before_row is null then raise exception 'Teacher not found'; end if;
 insert into public.teachers(id,name,phone_numbers,email,is_active) values(coalesce(p_id,gen_random_uuid()),p_name,p_phones,p_email,p_active)
 on conflict(id) do update set name=excluded.name,phone_numbers=excluded.phone_numbers,email=excluded.email,is_active=excluded.is_active,updated_at=now() returning id into result;
 perform app_private.audit('save_teacher',result::text,before_row,jsonb_build_object('name',p_name,'phones',p_phones,'email',p_email,'active',p_active)); perform app_private.bump(); return result;
end $$;

create function public.save_student(p_id uuid,p_record jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare active uuid; result uuid; before_row public.students; e public.student_enrollments; billed boolean;
begin
 perform app_private.require_staff(); select active_period_id into active from public.school_state where id for update;
 if exists(select 1 from jsonb_object_keys(p_record) k where k not in ('admission_number','name','gender','age','class_id','community_id','guardian_id','status','comment','registered_before','repeating','jean','parent_override','override_reason')) then raise exception 'Unknown or protected field'; end if;
 if app_private.role()<>'admin' and p_record ?| array['registered_before','repeating','jean','parent_override','override_reason'] then raise exception 'Only admin may change financial eligibility' using errcode='42501'; end if;
 select * into before_row from public.students where id=p_id;
 if p_id is not null and not found then raise exception 'Student not found'; end if;
 select * into e from public.student_enrollments where student_id=p_id and period_id=active;
 if p_id is not null and (p_record ? 'admission_number' and p_record->>'admission_number'<>before_row.admission_number) then raise exception 'Admission identifier is permanent'; end if;
 billed:=exists(select 1 from public.billing_snapshots where student_id=p_id and period_id=active);
 if p_record ? 'parent_override' and (p_record->>'parent_override')::numeric<>round((p_record->>'parent_override')::numeric,2) then raise exception 'Use exact kobo amounts for overrides'; end if;
 if billed and p_record ?| array['registered_before','repeating','jean','parent_override','override_reason'] then raise exception 'Billed eligibility is frozen; use audited charge corrections'; end if;
 insert into public.students(id,admission_number,name,gender,age,class_id,community_id,guardian_id,status,registered_before,comment)
 values(coalesce(p_id,gen_random_uuid()),coalesce(p_record->>'admission_number',before_row.admission_number),coalesce(p_record->>'name',before_row.name),coalesce(p_record->>'gender',before_row.gender),
 coalesce((p_record->>'age')::int,before_row.age),coalesce(p_record->>'class_id',before_row.class_id),coalesce(p_record->>'community_id',before_row.community_id),
 case when p_record ? 'guardian_id' then (p_record->>'guardian_id')::uuid else before_row.guardian_id end,
 coalesce(p_record->>'status',before_row.status,'active'),coalesce((p_record->>'registered_before')::boolean,before_row.registered_before,false),coalesce(p_record->>'comment',before_row.comment,''))
 on conflict(id) do update set name=excluded.name,gender=excluded.gender,age=excluded.age,class_id=excluded.class_id,community_id=excluded.community_id,guardian_id=excluded.guardian_id,status=excluded.status,registered_before=excluded.registered_before,comment=excluded.comment,updated_at=now() returning id into result;
 -- Enrollment is operational history; billing snapshots remain immutable when demographics change.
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
 if (select approved_at is not null from public.academic_periods where id=active) then perform app_private.bill_student(result,active); end if;
 perform app_private.audit('save_student',result::text,to_jsonb(before_row),p_record,p_record->>'override_reason'); perform app_private.bump(); return result;
end $$;

create function public.save_result(p_student uuid,p_period uuid,p_subject uuid,p_ca integer,p_exam integer,p_published boolean,p_reason text default null) returns void
language plpgsql security definer set search_path='' as $$
declare before_row jsonb;
begin
 perform app_private.require_staff(); perform 1 from public.school_state where id for update;
 if p_period<>(select active_period_id from public.school_state) then
   perform app_private.require_staff(true);
   if coalesce(length(trim(p_reason)),0)<5 then raise exception 'Historical correction requires a reason'; end if;
 end if;
 if not exists(select 1 from public.student_enrollments e join public.subjects s on s.class_id=e.class_id where e.student_id=p_student and e.period_id=p_period and s.id=p_subject) then raise exception 'Subject is not in the enrolled class'; end if;
 select to_jsonb(r) into before_row from public.results r where student_id=p_student and period_id=p_period and subject_id=p_subject;
 insert into public.results(student_id,period_id,subject_id,ca_score,exam_score,published) values(p_student,p_period,p_subject,p_ca,p_exam,p_published)
 on conflict(student_id,period_id,subject_id) do update set ca_score=excluded.ca_score,exam_score=excluded.exam_score,published=excluded.published,updated_at=now();
 perform app_private.audit('save_result',p_student::text,before_row,jsonb_build_object('period',p_period,'subject',p_subject,'ca',p_ca,'exam',p_exam,'published',p_published),p_reason); perform app_private.bump();
end $$;

create function public.prepare_next_period() returns uuid language plpgsql security definer set search_path='' as $$
declare source public.academic_periods; target uuid; next_session text; next_term integer;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for update;
 select p.* into source from public.academic_periods p join public.school_state s on s.active_period_id=p.id;
 next_term:=case when source.term=3 then 1 else source.term+1 end;
 next_session:=case when source.term=3 then (left(source.session,4)::int+1)::text||'/'||(right(source.session,4)::int+1)::text else source.session end;
 select id into target from public.academic_periods where session=next_session and term=next_term;
 if found then return target; end if;
 insert into public.academic_periods(session,term,model,registration_amount) values(next_session,next_term,source.model,source.registration_amount) returning id into target;
 -- Templates are draft references, never automatically approved.
 insert into public.class_fee_rates select target,class_id,tuition,parent_contribution,graduation from public.reference_fee_templates where term=next_term;
 insert into public.community_sponsor_rates select target,community_id,sponsor_id,weight from public.community_sponsor_rates where period_id=source.id;
 perform app_private.audit('prepare_period',target::text); perform app_private.bump(); return target;
end $$;

create function app_private.project_enrollments(p_target uuid,p_exceptions jsonb) returns setof public.student_enrollments
language plpgsql stable security definer set search_path='' as $$
declare source public.academic_periods; target public.academic_periods; e public.student_enrollments; ex jsonb; next_class text; new_session boolean;
begin
 select p.* into source from public.academic_periods p join public.school_state s on s.active_period_id=p.id;
 select * into target from public.academic_periods where id=p_target;
 if not found or target.status<>'draft' or target.period_order<>source.period_order+1 then raise exception 'Only the immediately following period can be declared'; end if;
 if p_exceptions is null or jsonb_typeof(p_exceptions)<>'object' then raise exception 'Exceptions must be keyed by student ID'; end if;
 if exists(select 1 from jsonb_object_keys(p_exceptions) k where not exists(select 1 from public.student_enrollments where period_id=source.id and student_id::text=k and status='active')) then raise exception 'Unknown or inactive promotion exception'; end if;
 new_session:=target.session<>source.session;
 for e in select * from public.student_enrollments where period_id=source.id and status='active' order by student_id loop
   ex:=coalesce(p_exceptions->e.student_id::text,'{}');
   if exists(select 1 from jsonb_object_keys(ex) k where k not in ('action','class_id','jean','parent_override','override_reason','repeating')) then raise exception 'Unknown promotion option'; end if;
   if ex ? 'action' and ex->>'action' not in ('promote','repeat','leave','graduate','place') then raise exception 'Invalid promotion action'; end if;
   if not new_session and (ex ?| array['action','class_id']) then raise exception 'Promotion actions require a new session'; end if;
   if new_session then
     select next_class_id into next_class from public.classes where id=e.class_id;
     e.repeating:=coalesce(ex->>'action','promote')='repeat';
     if ex->>'action'='leave' then e.status:='left';
     elsif ex->>'action'='graduate' or (coalesce(ex->>'action','promote')='promote' and next_class is null) then e.status:='graduated';
     elsif ex->>'action'='place' then
       if not exists(select 1 from public.classes where id=ex->>'class_id') then raise exception 'Choose a valid placement class'; end if;
       e.class_id:=ex->>'class_id';
     elsif not e.repeating then e.class_id:=next_class;
     end if;
     if e.status='active' then e.age:=e.age+1; end if;
   elsif ex ? 'repeating' then e.repeating:=(ex->>'repeating')::boolean;
   end if;
   -- Overrides are term-specific; Jean continues unless reviewed off.
   if (ex->>'parent_override')::numeric<>round((ex->>'parent_override')::numeric,2) then raise exception 'Use exact kobo amounts for overrides'; end if;
   e.parent_override:=(ex->>'parent_override')::numeric; e.override_reason:=ex->>'override_reason';
   if e.parent_override is not null and coalesce(length(trim(e.override_reason)),0)<5 then raise exception 'Override requires a reason'; end if;
   e.jean:=coalesce((ex->>'jean')::boolean,e.jean); e.period_id:=p_target;
   return next e;
 end loop;
end $$;

create function public.preview_declaration(p_target uuid,p_exceptions jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare target public.academic_periods; e public.student_enrollments; f public.class_fee_rates; weights jsonb; split jsonb;
 parent_total numeric:=0; sponsor_total numeric:=0; enrollment_count integer:=0; graduated integer:=0; left_count integer:=0;
 reg numeric; token text; parent_debt numeric; sponsor_debt numeric;
begin
 perform app_private.require_staff(true); perform 1 from public.school_state where id for share;
 if exists(select 1 from public.academic_periods p join public.school_state s on s.active_period_id=p.id where p.approved_at is null) then raise exception 'Approve and bill the current term before declaring another'; end if;
 if exists(select 1 from public.student_enrollments en join public.school_state s on s.active_period_id=en.period_id where en.status='active' and not exists(select 1 from public.billing_snapshots b where b.student_id=en.student_id and b.period_id=en.period_id)) then raise exception 'Current-term billing is incomplete'; end if;
 select * into target from public.academic_periods where id=p_target;
 if target.approved_at is null then raise exception 'Review and approve next-period fees before previewing declaration'; end if;
 for e in select * from app_private.project_enrollments(p_target,p_exceptions) loop
   if e.status='graduated' then graduated:=graduated+1; continue; end if;
   if e.status='left' then left_count:=left_count+1; continue; end if;
   enrollment_count:=enrollment_count+1;
   if e.age>100 then raise exception 'School age exceeds the supported range'; end if;
   select * into f from public.class_fee_rates where period_id=p_target and class_id=e.class_id;
   if not found then raise exception 'Missing class rate'; end if;
   select coalesce(jsonb_object_agg(sponsor_id,weight),'{}') into weights from public.community_sponsor_rates where period_id=p_target and community_id=e.community_id;
   split:=app_private.split_tuition(f.tuition,f.parent_contribution,target.model,(select sponsorship_eligible from public.classes where id=e.class_id) and not e.repeating,e.jean,weights,e.parent_override);
   reg:=case when (select registered_before from public.students where id=e.student_id) or exists(select 1 from public.charges where student_id=e.student_id and category='registration') then 0 else target.registration_amount end;
   parent_total:=parent_total+(split->>'parent')::numeric+reg+f.graduation;
   sponsor_total:=sponsor_total+f.tuition-(split->>'parent')::numeric;
 end loop;
 select coalesce(sum(app_private.balance(id)) filter(where payer_type='parent'),0),coalesce(sum(app_private.balance(id)) filter(where payer_type='sponsor'),0) into parent_debt,sponsor_debt from public.charges;
 select md5(revision::text||p_target::text||target.config_version::text||p_exceptions::text) into token from public.school_state;
 return jsonb_build_object('token',token,'target',to_jsonb(target),'enrolled',enrollment_count,'graduated',graduated,'left',left_count,'parent_charges',parent_total,'sponsor_commitments',sponsor_total,'parent_outstanding',parent_debt,'sponsor_outstanding',sponsor_debt);
end $$;

create function public.confirm_declaration(p_request uuid,p_target uuid,p_token text,p_exceptions jsonb default '{}') returns uuid
language plpgsql security definer set search_path='' as $$
declare payload jsonb; previous public.period_declarations; preview jsonb; source uuid; e public.student_enrollments; declaration uuid;
begin
 perform app_private.require_staff(true); select active_period_id into source from public.school_state where id for update;
 payload:=jsonb_build_object('target',p_target,'token',p_token,'exceptions',p_exceptions);
 select * into previous from public.period_declarations where request_id=p_request;
 if found then if previous.request_payload<>payload then raise exception 'Request key already used'; end if; return previous.id; end if;
 preview:=public.preview_declaration(p_target,p_exceptions);
 if p_token is null or preview->>'token'<>p_token then raise exception 'Preview is stale; refresh and review again'; end if;
 -- Materialize before changing active state; project uses the original source period.
 for e in select * from app_private.project_enrollments(p_target,p_exceptions) loop
   insert into public.student_enrollments values(e.*);
   update public.students set class_id=e.class_id,age=e.age,status=e.status,updated_at=now() where id=e.student_id;
 end loop;
 update public.academic_periods set status='closed',closed_at=now() where id=source;
 update public.academic_periods set status='active',opened_at=now() where id=p_target;
 update public.school_state set active_period_id=p_target,revision=revision+1 where id;
 for e in select * from public.student_enrollments where period_id=p_target and status='active' loop perform app_private.bill_student(e.student_id,p_target); end loop;
 insert into public.period_declarations(request_id,request_payload,source_period_id,target_period_id,preview,actor_id) values(p_request,payload,source,p_target,preview,auth.uid()) returning id into declaration;
 perform app_private.audit('declare_period',declaration::text,null,preview); return declaration;
end $$;

grant execute on function public.save_guardian(uuid,text,text[],text),public.save_teacher(uuid,text,text[],text,boolean),public.save_student(uuid,jsonb),public.save_result(uuid,uuid,uuid,integer,integer,boolean,text),public.prepare_next_period(),public.preview_declaration(uuid,jsonb),public.confirm_declaration(uuid,uuid,text,jsonb) to authenticated;
