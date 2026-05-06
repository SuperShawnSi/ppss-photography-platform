alter table public.access_invites
  add column if not exists token_plain text;

create unique index if not exists idx_access_invites_token_plain
  on public.access_invites (token_plain)
  where token_plain is not null;
