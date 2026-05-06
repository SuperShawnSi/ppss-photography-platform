create extension if not exists "pgcrypto";

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name varchar(50) not null,
  slug varchar(50) not null unique,
  sort_order integer not null default 0,
  cover_photo_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  title varchar(200) not null,
  description text,
  category_id uuid references public.categories(id) on delete set null,
  r2_key varchar(255) not null,
  thumbnail_key varchar(255) not null,
  blur_data_url text,
  width integer,
  height integer,
  make varchar(100),
  model varchar(100),
  lens varchar(100),
  focal_length varchar(20),
  aperture varchar(10),
  shutter_speed varchar(20),
  iso integer,
  taken_at timestamptz,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.categories
  add constraint categories_cover_photo_id_fkey
  foreign key (cover_photo_id)
  references public.photos(id)
  on delete set null;

create index if not exists idx_photos_created_at_desc on public.photos(created_at desc);
create index if not exists idx_photos_category_id on public.photos(category_id);

alter table public.photos enable row level security;
alter table public.categories enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'photos' and policyname = 'Public read published photos'
  ) then
    create policy "Public read published photos" on public.photos
      for select
      using (is_published = true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'photos' and policyname = 'Authenticated full access photos'
  ) then
    create policy "Authenticated full access photos" on public.photos
      for all
      using (auth.role() = 'authenticated')
      with check (auth.role() = 'authenticated');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'categories' and policyname = 'Public read categories'
  ) then
    create policy "Public read categories" on public.categories
      for select
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'categories' and policyname = 'Authenticated full access categories'
  ) then
    create policy "Authenticated full access categories" on public.categories
      for all
      using (auth.role() = 'authenticated')
      with check (auth.role() = 'authenticated');
  end if;
end $$;
