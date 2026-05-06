alter table public.photo_collections enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'photo_collections'
      and policyname = 'Public read photo collections for published photos'
  ) then
    create policy "Public read photo collections for published photos"
      on public.photo_collections
      for select
      to anon, authenticated
      using (
        exists (
          select 1
          from public.photos p
          where p.id = photo_collections.photo_id
            and p.is_published = true
        )
      );
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'photo_collections'
      and policyname = 'Authenticated full access photo collections'
  ) then
    create policy "Authenticated full access photo collections"
      on public.photo_collections
      for all
      to authenticated
      using (true)
      with check (true);
  end if;
end $$;
