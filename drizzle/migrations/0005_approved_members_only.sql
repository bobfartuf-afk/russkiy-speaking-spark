create table public.access_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
create index access_requests_created_idx on public.access_requests (created_at desc);
grant select on public.access_requests to authenticated;
grant all on public.access_requests to service_role;
alter table public.access_requests enable row level security;
create policy "Own or moderator reads requests" on public.access_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'moderator')));

create or replace function public.is_member(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('user','moderator'))
$$;
revoke execute on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated, service_role;

create or replace function public.approve_member(_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'moderator') then raise exception 'forbidden'; end if;
  insert into public.user_roles (user_id, role) values (_user_id, 'user') on conflict do nothing;
  delete from public.access_requests where user_id = _user_id;
end $$;
revoke execute on function public.approve_member(uuid) from public, anon;
grant execute on function public.approve_member(uuid) to authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.user_roles where role = 'moderator') then
    insert into public.user_roles (user_id, role) values (new.id, 'moderator');
  else
    insert into public.access_requests (user_id, email) values (new.id, new.email) on conflict do nothing;
  end if;
  return new;
end $$;

insert into public.access_requests (user_id, email)
  select u.id, u.email from auth.users u
  where not exists (select 1 from public.user_roles r where r.user_id = u.id)
  on conflict do nothing;

drop policy "Read products" on public.products;
create policy "Read products" on public.products for select to authenticated using ((select public.is_member((select auth.uid()))));
drop policy "Add products" on public.products;
create policy "Add products" on public.products for insert to authenticated with check (created_by = (select auth.uid()) and (select public.is_member((select auth.uid()))));
drop policy "Read prices" on public.prices;
create policy "Read prices" on public.prices for select to authenticated using ((select public.is_member((select auth.uid()))));
drop policy "Add prices" on public.prices;
create policy "Add prices" on public.prices for insert to authenticated with check (created_by = (select auth.uid()) and (select public.is_member((select auth.uid()))));
drop policy "Read photos" on storage.objects;
create policy "Read photos" on storage.objects for select to authenticated using (bucket_id = 'photos' and (select public.is_member((select auth.uid()))));
drop policy "Upload photos" on storage.objects;
create policy "Upload photos" on storage.objects for insert to authenticated with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid()::text) and (select public.is_member((select auth.uid()))));