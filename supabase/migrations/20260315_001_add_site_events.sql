create table if not exists public.site_events (
  id bigserial primary key,
  event_type text not null check (
    event_type in (
      'page_view',
      'photo_detail_view',
      'search_apply',
      'collection_open',
      'api_error',
      'r2_miss'
    )
  ),
  path text not null default '/',
  metadata jsonb not null default '{}'::jsonb,
  request_ip text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists idx_site_events_created_at_desc
  on public.site_events (created_at desc);

create index if not exists idx_site_events_type_created_at_desc
  on public.site_events (event_type, created_at desc);

create index if not exists idx_site_events_path_created_at_desc
  on public.site_events (path, created_at desc);

alter table public.site_events enable row level security;
