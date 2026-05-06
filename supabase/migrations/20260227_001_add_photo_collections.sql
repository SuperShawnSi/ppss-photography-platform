-- Enable multi-collection assignment for photos
create table if not exists public.photo_collections (
  photo_id uuid not null references public.photos(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (photo_id, category_id)
);

create index if not exists photo_collections_category_idx
  on public.photo_collections (category_id);

create index if not exists photo_collections_photo_idx
  on public.photo_collections (photo_id);

-- Backfill existing primary category assignments
insert into public.photo_collections (photo_id, category_id)
select p.id, p.category_id
from public.photos p
where p.category_id is not null
on conflict (photo_id, category_id) do nothing;
