create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name varchar(50) not null,
  slug varchar(50) not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.photo_tags (
  photo_id uuid not null references public.photos(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (photo_id, tag_id)
);

alter table public.photos
  add column if not exists focal_length_mm numeric(6,2),
  add column if not exists aperture_value numeric(4,2);

create index if not exists idx_photos_published_created_at
  on public.photos(is_published, created_at desc);
create index if not exists idx_photos_category_published
  on public.photos(category_id, is_published);
create index if not exists idx_photos_focal_length_mm
  on public.photos(focal_length_mm);
create index if not exists idx_photos_aperture_value
  on public.photos(aperture_value);
create index if not exists idx_photo_tags_tag_id_photo_id
  on public.photo_tags(tag_id, photo_id);
create index if not exists idx_photo_tags_photo_id
  on public.photo_tags(photo_id);

alter table public.tags enable row level security;
alter table public.photo_tags enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'tags' and policyname = 'Public read tags'
  ) then
    create policy "Public read tags" on public.tags
      for select
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'tags' and policyname = 'Authenticated full access tags'
  ) then
    create policy "Authenticated full access tags" on public.tags
      for all
      using (auth.role() = 'authenticated')
      with check (auth.role() = 'authenticated');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'photo_tags' and policyname = 'Public read photo tags'
  ) then
    create policy "Public read photo tags" on public.photo_tags
      for select
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'photo_tags' and policyname = 'Authenticated full access photo tags'
  ) then
    create policy "Authenticated full access photo tags" on public.photo_tags
      for all
      using (auth.role() = 'authenticated')
      with check (auth.role() = 'authenticated');
  end if;
end $$;
