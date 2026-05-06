alter table public.photos
  add column if not exists location varchar(120);

create index if not exists idx_photos_location
  on public.photos(location);
