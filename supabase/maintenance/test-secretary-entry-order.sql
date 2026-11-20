begin;
do $$
declare active uuid; actor uuid; older uuid:=gen_random_uuid(); newer uuid:=gen_random_uuid(); other_class uuid:=gen_random_uuid(); page jsonb;
begin
 select id into actor from public.profiles where role='admin' and is_active limit 1;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 select active_period_id into active from public.school_state where id;
 insert into public.students(id,admission_number,name,gender,age,class_id,community_id,created_at) values
 (older,'ORDERTEST'||upper(replace(older::text,'-','')),'ORDERTEST Alpha older','Female',3,'pre-nursery','ikot-ebak',now()-interval '2 days'),
 (newer,'ORDERTEST'||upper(replace(newer::text,'-','')),'ORDERTEST Zulu newer','Female',3,'pre-nursery','ikot-ebak',now()-interval '1 day'),
 (other_class,'ORDERTEST'||upper(replace(other_class::text,'-','')),'ORDERTEST Another class','Female',10,'basic-6','ikot-ebak',now());
 insert into public.student_enrollments(student_id,period_id,class_id,community_id,age,status)
 select id,active,class_id,community_id,age,'active' from public.students where id in (older,newer,other_class);
 page:=public.secretary_student_register(active,0,10,'ORDERTEST');
 if (page->'records'->0->>'id')::uuid<>newer or (page->'records'->1->>'id')::uuid<>older
   or (page->'records'->2->>'id')::uuid<>other_class then raise exception 'Class grouping or newest-first class ordering failed'; end if;
 page:=public.secretary_student_register(active,1,1,'ORDERTEST');
 if (page->'records'->0->>'id')::uuid<>older then raise exception 'Ordering did not survive pagination'; end if;
 update public.students set name='ORDERTEST Changed older',updated_at=now() where id=older;
 page:=public.secretary_student_register(active,0,10,'ORDERTEST');
 if (page->'records'->0->>'id')::uuid<>newer then raise exception 'Editing a record changed entry order'; end if;
 page:=public.secretary_student_register(active,0,10,'ORDERTEST','basic-6');
 if (page->>'total')::int<>1 or (page->'records'->0->>'id')::uuid<>other_class then raise exception 'Class filter failed'; end if;
 page:=public.student_register(active,0,10,'ORDERTEST');
 if (page->'records'->0->>'id')::uuid<>older then raise exception 'Admin class and name ordering changed'; end if;
end $$;
select 'passed' as secretary_class_grouping_checks;
rollback;
