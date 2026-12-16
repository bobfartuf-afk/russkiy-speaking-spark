create type public.app_role as enum ('moderator', 'user');
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Own roles" on public.user_roles for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.user_roles where role = 'moderator') then
    insert into public.user_roles (user_id, role) values (new.id, 'moderator');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.products (
  barcode text primary key check (length(barcode) between 1 and 64),
  name text not null default '',
  photo_url text,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index products_created_at_idx on public.products (created_at desc);
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant all on public.products to service_role;
alter table public.products enable row level security;
create policy "Read products" on public.products for select to anon, authenticated using (true);
create policy "Add products" on public.products for insert to authenticated with check (created_by = (select auth.uid()));
create policy "Edit products" on public.products for update to authenticated using (true) with check (true);
create policy "Moderator deletes products" on public.products for delete to authenticated using ((select public.has_role((select auth.uid()), 'moderator')));

create table public.prices (
  id uuid primary key default gen_random_uuid(),
  product_barcode text not null references public.products(barcode) on delete cascade,
  price numeric(12,2) not null check (price > 0),
  address text not null check (length(trim(address)) > 0),
  sold_on date not null,
  receipt_url text not null check (length(receipt_url) > 0),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index prices_product_idx on public.prices (product_barcode, price);
grant select on public.prices to anon, authenticated;
grant insert, delete on public.prices to authenticated;
grant all on public.prices to service_role;
alter table public.prices enable row level security;
create policy "Read prices" on public.prices for select to anon, authenticated using (true);
create policy "Add prices" on public.prices for insert to authenticated with check (created_by = (select auth.uid()));
create policy "Moderator deletes prices" on public.prices for delete to authenticated using ((select public.has_role((select auth.uid()), 'moderator')));

create policy "Read photos" on storage.objects for select to anon, authenticated using (bucket_id = 'photos');
create policy "Upload photos" on storage.objects for insert to authenticated with check (bucket_id = 'photos');
create policy "Moderator deletes photos" on storage.objects for delete to authenticated using (bucket_id = 'photos' and (select public.has_role((select auth.uid()), 'moderator')));