create table if not exists public.access_invites (
  id uuid primary key default gen_random_uuid(),
  label text,
  token_hash text not null unique,
  max_uses integer not null default 1 check (max_uses > 0),
  used_count integer not null default 0 check (used_count >= 0),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_by_user_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists idx_access_invites_expires_at on public.access_invites (expires_at desc);
create index if not exists idx_access_invites_created_at on public.access_invites (created_at desc);

create table if not exists public.access_invite_logs (
  id bigserial primary key,
  invite_id uuid references public.access_invites(id) on delete set null,
  status text not null,
  reason text,
  request_ip text,
  user_agent text,
  next_path text,
  created_at timestamptz not null default now()
);

create index if not exists idx_access_invite_logs_invite_id on public.access_invite_logs (invite_id, created_at desc);
create index if not exists idx_access_invite_logs_created_at on public.access_invite_logs (created_at desc);

alter table public.access_invites enable row level security;
alter table public.access_invite_logs enable row level security;
