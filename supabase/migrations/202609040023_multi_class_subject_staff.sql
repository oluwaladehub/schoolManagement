-- Batch curriculum setup while retaining one durable subject row per class.

create or replace function public.save_subjects_for_classes(
  p_name text,
  p_classes text[],
  p_teachers uuid[],
  p_period uuid
) returns uuid[]
language plpgsql security definer set search_path='' as $$
declare v_class_id text; v_teacher_id uuid; v_subject_id uuid; subject_ids uuid[]:='{}';
begin
 perform app_private.require_staff(); perform 1 from public.school_state where id for update;
 if p_period is distinct from (select active_period_id from public.school_state) then raise exception 'The active term changed. Refresh before saving subjects'; end if;
 if coalesce(length(trim(p_name)),0)=0 then raise exception 'Subject name required'; end if;
 if coalesce(array_length(p_classes,1),0)=0 then raise exception 'Choose at least one class'; end if;
 if coalesce(array_length(p_teachers,1),0)>0 then perform app_private.require_staff(true); end if;
 foreach v_class_id in array p_classes loop
   if not exists(select 1 from public.classes c where c.id=v_class_id) then raise exception 'Unknown class (%)',v_class_id; end if;
   select s.id into v_subject_id from public.subjects s where s.class_id=v_class_id and lower(trim(s.name))=lower(trim(p_name));
   if v_subject_id is null then v_subject_id:=public.save_subject(null,v_class_id,trim(p_name));
   elsif not app_private.subject_in_period(v_subject_id,p_period) then raise exception 'The subject already exists historically in class % but is not offered this term',v_class_id;
   end if;
   subject_ids:=array_append(subject_ids,v_subject_id);
   foreach v_teacher_id in array coalesce(p_teachers,'{}'::uuid[]) loop
     perform public.assign_teacher(v_teacher_id,v_subject_id,p_period);
   end loop;
 end loop;
 return subject_ids;
end $$;

create or replace function public.assign_teachers(
  p_subject uuid,
  p_teachers uuid[],
  p_period uuid
) returns void
language plpgsql security definer set search_path='' as $$
declare v_teacher_id uuid;
begin
 perform app_private.require_staff(true);
 if coalesce(array_length(p_teachers,1),0)=0 then raise exception 'Choose at least one teacher'; end if;
 foreach v_teacher_id in array p_teachers loop perform public.assign_teacher(v_teacher_id,p_subject,p_period); end loop;
end $$;

revoke all on function public.save_subjects_for_classes(text,text[],uuid[],uuid),public.assign_teachers(uuid,uuid[],uuid) from public,anon,authenticated;
grant execute on function public.save_subjects_for_classes(text,text[],uuid[],uuid),public.assign_teachers(uuid,uuid[],uuid) to authenticated;

select app_private.bump();
