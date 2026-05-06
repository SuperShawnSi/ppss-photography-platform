create table if not exists public.site_stats (
  key text primary key,
  published_photo_count integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.site_stats (key, published_photo_count, updated_at)
values (
  'global',
  (
    select count(*)::integer
    from public.photos
    where is_published = true
  ),
  now()
)
on conflict (key) do update
set
  published_photo_count = excluded.published_photo_count,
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
    insert into public.site_stats (key, published_photo_count, updated_at)
    values ('global', greatest(delta, 0), now())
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

drop trigger if exists trg_sync_site_stats_published_photo_count on public.photos;
create trigger trg_sync_site_stats_published_photo_count
after insert or update of is_published or delete
on public.photos
for each row
execute function public.sync_site_stats_published_photo_count();

update public.site_stats
set
  published_photo_count = (
    select count(*)::integer
    from public.photos
    where is_published = true
  ),
  updated_at = now()
where key = 'global';
