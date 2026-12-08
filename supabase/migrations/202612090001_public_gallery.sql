-- Public school gallery with optional event groups (albums) managed by secretary/admin staff.

create table if not exists public.gallery_groups (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 120),
  slug text not null unique,
  description text not null default '',
  event_date date,
  cover_image_url text,
  is_published boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.gallery_groups(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 140),
  caption text not null default '',
  category text not null default 'School life',
  image_url text not null,
  storage_path text,
  sort_order integer not null default 0,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists gallery_photos_group_idx on public.gallery_photos (group_id, sort_order, created_at desc);
create index if not exists gallery_groups_sort_idx on public.gallery_groups (sort_order, event_date desc nulls last, created_at desc);

alter table public.gallery_groups enable row level security;
alter table public.gallery_photos enable row level security;

grant select on public.gallery_groups, public.gallery_photos to anon, authenticated;
grant insert, update, delete on public.gallery_groups, public.gallery_photos to authenticated;

drop policy if exists gallery_groups_public_read on public.gallery_groups;
create policy gallery_groups_public_read on public.gallery_groups
  for select to anon, authenticated
  using (is_published or app_private.role() in ('admin', 'secretary'));

drop policy if exists gallery_groups_staff_write on public.gallery_groups;
create policy gallery_groups_staff_write on public.gallery_groups
  for all to authenticated
  using (app_private.role() in ('admin', 'secretary'))
  with check (app_private.role() in ('admin', 'secretary'));

drop policy if exists gallery_photos_public_read on public.gallery_photos;
create policy gallery_photos_public_read on public.gallery_photos
  for select to anon, authenticated
  using (
    group_id is null
    or exists (
      select 1 from public.gallery_groups g
      where g.id = group_id and g.is_published
    )
    or app_private.role() in ('admin', 'secretary')
  );

drop policy if exists gallery_photos_staff_write on public.gallery_photos;
create policy gallery_photos_staff_write on public.gallery_photos
  for all to authenticated
  using (app_private.role() in ('admin', 'secretary'))
  with check (app_private.role() in ('admin', 'secretary'));

-- Public Storage bucket for secretary/admin gallery uploads
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gallery-photos',
  'gallery-photos',
  true,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists gallery_photos_bucket_read on storage.objects;
create policy gallery_photos_bucket_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'gallery-photos');

drop policy if exists gallery_photos_bucket_insert on storage.objects;
create policy gallery_photos_bucket_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'gallery-photos'
    and app_private.role() in ('admin', 'secretary')
  );

drop policy if exists gallery_photos_bucket_delete on storage.objects;
create policy gallery_photos_bucket_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'gallery-photos'
    and app_private.role() in ('admin', 'secretary')
  );

-- Seed initial mock groups and photos so the gallery is populated immediately
insert into public.gallery_groups (id, title, slug, description, event_date, cover_image_url, is_published, sort_order)
values
  (
    '11111111-1111-4111-8111-111111111101',
    'Fishing Day',
    'fishing-day',
    'Outdoor discovery, nature learning and joyful teamwork by the water during our school excursion.',
    '2026-10-18',
    'https://images.unsplash.com/photo-1594608661623-aa0bd3a69d98?auto=format&fit=crop&w=1200&q=85',
    true,
    1
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Classroom Moments',
    'classroom-moments',
    'Curious minds reading, collaborating and building strong foundations every day.',
    '2026-09-25',
    'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=85',
    true,
    2
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'Creative Play & Arts',
    'creative-play-arts',
    'Hands-on discovery, colourful learning materials and early years imagination.',
    '2026-11-04',
    'https://images.unsplash.com/photo-1596464716127-f2a82984de30?auto=format&fit=crop&w=1200&q=85',
    true,
    3
  )
on conflict (id) do nothing;

insert into public.gallery_photos (id, group_id, title, caption, category, image_url, sort_order)
values
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111101',
    'Morning excursion smiles',
    'Primary pupils gathered outdoors ready for Fishing Day activities.',
    'Fishing Day',
    'https://images.unsplash.com/photo-1594608661623-aa0bd3a69d98?auto=format&fit=crop&w=1200&q=85',
    1
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111101',
    'Exploring nature together',
    'Learning about water habitats and teamwork in small groups.',
    'Fishing Day',
    'https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=1200&q=85',
    2
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    '11111111-1111-4111-8111-111111111101',
    'Friendship by the park',
    'Celebrating our favourite catches and stories from Fishing Day.',
    'Fishing Day',
    'https://images.unsplash.com/photo-1472162072942-cd5147eb3902?auto=format&fit=crop&w=1200&q=85',
    3
  ),
  (
    '22222222-2222-4222-8222-222222222204',
    '11111111-1111-4111-8111-111111111102',
    'Learning together',
    'Teacher supporting pupils during an interactive classroom lesson.',
    'Classroom',
    'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=85',
    1
  ),
  (
    '22222222-2222-4222-8222-222222222205',
    '11111111-1111-4111-8111-111111111102',
    'Growing confidence',
    'Young learners collaborating on numeracy exercises at a table.',
    'Primary',
    'https://images.unsplash.com/photo-1588072432836-e10032774350?auto=format&fit=crop&w=1200&q=85',
    2
  ),
  (
    '22222222-2222-4222-8222-222222222206',
    '11111111-1111-4111-8111-111111111102',
    'A culture of reading',
    'Quiet reading hour in a bright primary classroom.',
    'Literacy',
    'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?auto=format&fit=crop&w=1200&q=85',
    3
  ),
  (
    '22222222-2222-4222-8222-222222222207',
    '11111111-1111-4111-8111-111111111103',
    'Learning through discovery',
    'Children using colourful hands-on learning materials.',
    'Activities',
    'https://images.unsplash.com/photo-1596464716127-f2a82984de30?auto=format&fit=crop&w=1200&q=85',
    1
  ),
  (
    '22222222-2222-4222-8222-222222222208',
    '11111111-1111-4111-8111-111111111103',
    'Curious beginnings',
    'Early years pupils taking part in guided creative play.',
    'Early years',
    'https://images.unsplash.com/photo-1577896851231-70ef18881754?auto=format&fit=crop&w=1200&q=85',
    2
  ),
  (
    '22222222-2222-4222-8222-222222222209',
    null,
    'Bright morning focus',
    'A focused start to the school day at Wesley Nur & Pri.',
    'School life',
    'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=1200&q=85',
    1
  )
on conflict (id) do nothing;
