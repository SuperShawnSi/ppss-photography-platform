insert into public.categories (name, slug, sort_order)
values
  ('Landscape', 'landscape', 1),
  ('Street', 'street', 2),
  ('Portrait', 'portrait', 3)
on conflict (slug) do nothing;
