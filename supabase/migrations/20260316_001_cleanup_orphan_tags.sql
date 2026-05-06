delete from public.tags as t
where not exists (
  select 1
  from public.photo_tags as pt
  where pt.tag_id = t.id
);

create or replace function public.cleanup_orphan_tags()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.tags as t
  where not exists (
    select 1
    from public.photo_tags as pt
    where pt.tag_id = t.id
  );

  return null;
end;
$$;

drop trigger if exists trg_cleanup_orphan_tags_on_photo_tags_change on public.photo_tags;

create trigger trg_cleanup_orphan_tags_on_photo_tags_change
after delete or update on public.photo_tags
for each statement
execute function public.cleanup_orphan_tags();
