alter table public.app_settings
  add column if not exists jwt_ttl_minutes integer not null default 10 check (jwt_ttl_minutes between 1 and 1440);
