-- Optional current portraits shared by the admin and secretary portals.
-- Private buckets: signed URLs are issued only to active operational staff.
alter table public.students add column photo_path text;
alter table public.teachers add column photo_path text;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('student-photos','student-photos',false,5242880,array['image/jpeg','image/png','image/webp']),
       ('staff-photos','staff-photos',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create policy school_portrait_read on storage.objects for select to authenticated
using(bucket_id in ('student-photos','staff-photos') and app_private.role() in ('admin','secretary'));
create policy school_portrait_upload on storage.objects for insert to authenticated
with check (
  app_private.role() in ('admin','secretary')
  and (storage.foldername(name))[2]=auth.uid()::text
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
  and ((bucket_id='student-photos' and exists(select 1 from public.students s where s.id::text=(storage.foldername(name))[1]))
    or (bucket_id='staff-photos' and exists(select 1 from public.teachers t where t.id::text=(storage.foldername(name))[1])))
);
-- Immutable objects avoid cached old portraits and accidental concurrent replacement.
-- Unlinked uploads/old versions may be cleaned by trusted maintenance through Storage.

create function public.profile_photos(p_kind text,p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform app_private.require_staff();
  if coalesce(cardinality(p_ids),0)>500 then raise exception 'Load at most 500 portraits at a time'; end if;
  if p_kind='student' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'path',photo_path)),'[]'::jsonb) from public.students where id=any(p_ids));
  elsif p_kind='staff' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'path',photo_path)),'[]'::jsonb) from public.teachers where id=any(p_ids));
  end if;
  raise exception 'Unknown portrait type';
end $$;

create function public.save_profile_photo(p_kind text,p_id uuid,p_path text,p_expected text) returns void
language plpgsql security definer set search_path='' as $$
declare previous_path text;
begin
  perform app_private.require_staff();
  -- Match existing mutation lock order and make compare-and-set atomic.
  perform 1 from public.school_state where id for update;
  if p_kind='student' then
    select photo_path into previous_path from public.students where id=p_id for update;
  elsif p_kind='staff' then
    select photo_path into previous_path from public.teachers where id=p_id for update;
  else raise exception 'Unknown portrait type';
  end if;
  if not found then raise exception 'Record not found'; end if;
  if previous_path is distinct from p_expected then raise exception 'This picture changed. Refresh the record before replacing it'; end if;
  if p_path is null or split_part(p_path,'/',1)<>p_id::text or split_part(p_path,'/',2)<>auth.uid()::text
    or not exists(select 1 from storage.objects where bucket_id=p_kind||'-photos' and name=p_path) then
    raise exception 'Upload a picture for this record first';
  end if;
  if p_kind='student' then
    update public.students set photo_path=p_path where id=p_id;
  else
    update public.teachers set photo_path=p_path where id=p_id;
  end if;
  perform app_private.audit('save_'||p_kind||'_photo',p_id::text,jsonb_build_object('path',previous_path),jsonb_build_object('path',p_path));
  perform app_private.bump();
end $$;
revoke all on function public.profile_photos(text,uuid[]),public.save_profile_photo(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.profile_photos(text,uuid[]),public.save_profile_photo(text,uuid,text,text) to authenticated;
