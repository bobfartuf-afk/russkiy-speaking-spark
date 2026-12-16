alter table public.app_settings
  add column pow_difficulty_bits integer not null default 16 check (pow_difficulty_bits between 0 and 24),
  add column pow_salt_ttl_seconds integer not null default 120 check (pow_salt_ttl_seconds between 30 and 900),
  add column captcha_ttl_minutes integer not null default 10 check (captcha_ttl_minutes between 1 and 60);

create table public.pow_challenges (
  salt text primary key,
  difficulty_bits integer not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
grant all on public.pow_challenges to service_role;
alter table public.pow_challenges enable row level security;
create index pow_challenges_expires_at_idx on public.pow_challenges (expires_at);