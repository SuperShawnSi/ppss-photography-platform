alter table public.site_stats
add column if not exists total_collection_count integer not null default 0;

insert into public.site_stats (key, published_photo_count, total_collection_count, updated_at)
values (
  'global',
  (
    select count(*)::integer
    from public.photos
    where is_published = true
  ),
  (
    select count(*)::integer
    from public.categories
  ),
  now()
)
on conflict (key) do update
set
  published_photo_count = excluded.published_photo_count,
  total_collection_count = excluded.total_collection_count,
  updated_at = now();

create or replace function public.sync_site_stats_published_photo_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  delta integer := 0;
begin
  if tg_op = 'INSERT' then
    if new.is_published then
      delta := 1;
    end if;
  elsif tg_op = 'DELETE' then
    if old.is_published then
      delta := -1;
    end if;
  else
    if coalesce(old.is_published, false) = coalesce(new.is_published, false) then
      return new;
    end if;
    if new.is_published then
      delta := 1;
    else
      delta := -1;
    end if;
  end if;

  if delta <> 0 then
    insert into public.site_stats (key, published_photo_count, total_collection_count, updated_at)
    values (
      'global',
      (
        select count(*)::integer
        from public.photos
        where is_published = true
      ),
      (
        select count(*)::integer
        from public.categories
      ),
      now()
    )
    on conflict (key) do update
    set
      published_photo_count = greatest(0, public.site_stats.published_photo_count + delta),
      updated_at = now();
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

create or replace function public.sync_site_stats_total_collection_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  delta integer := 0;
begin
  if tg_op = 'INSERT' then
    delta := 1;
  elsif tg_op = 'DELETE' then
    delta := -1;
  else
    return new;
  end if;

  insert into public.site_stats (key, published_photo_count, total_collection_count, updated_at)
  values (
    'global',
    (
      select count(*)::integer
      from public.photos
      where is_published = true
    ),
    (
      select count(*)::integer
      from public.categories
    ),
    now()
  )
  on conflict (key) do update
  set
    total_collection_count = greatest(0, public.site_stats.total_collection_count + delta),
    updated_at = now();

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sync_site_stats_total_collection_count on public.categories;
create trigger trg_sync_site_stats_total_collection_count
after insert or delete
on public.categories
for each row
execute function public.sync_site_stats_total_collection_count();

update public.site_stats
set
  published_photo_count = (
    select count(*)::integer
    from public.photos
    where is_published = true
  ),
  total_collection_count = (
    select count(*)::integer
    from public.categories
  ),
  updated_at = now()
where key = 'global';
