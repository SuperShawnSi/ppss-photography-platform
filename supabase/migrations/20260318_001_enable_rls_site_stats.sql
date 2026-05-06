alter table public.site_stats enable row level security;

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

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'site_stats'
      and policyname = 'Public read global site stats'
  ) then
    create policy "Public read global site stats"
    on public.site_stats
    for select
    to anon, authenticated
    using (key = 'global');
  end if;
end
$$;
