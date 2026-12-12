create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_nickname_unique on public.profiles (lower(nickname));
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index categories_parent_name_unique on public.categories (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
create index categories_parent_idx on public.categories (parent_id, sort_order, name);
grant select on public.categories to authenticated;
grant insert, update, delete on public.categories to authenticated;
grant all on public.categories to service_role;
alter table public.categories enable row level security;

create table public.user_controls (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  muted_until timestamptz,
  blocked boolean not null default false,
  daily_product_limit integer check (daily_product_limit is null or daily_product_limit >= 0),
  updated_at timestamptz not null default now()
);
grant select on public.user_controls to authenticated;
grant all on public.user_controls to service_role;
alter table public.user_controls enable row level security;

create table public.app_settings (
  id boolean primary key default true check (id),
  default_daily_product_limit integer check (default_daily_product_limit is null or default_daily_product_limit >= 0),
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id, default_daily_product_limit) values (true, 10);
grant select on public.app_settings to authenticated;
grant update on public.app_settings to authenticated;
grant all on public.app_settings to service_role;
alter table public.app_settings enable row level security;

alter table public.products add column category_id uuid references public.categories(id) on delete set null;
alter table public.products add column locked_fields text[] not null default '{}';
alter table public.products add column updated_at timestamptz not null default now();
create index products_category_idx on public.products(category_id);
alter table public.products drop constraint if exists products_locked_fields_allowed;
alter table public.products add constraint products_locked_fields_allowed check (locked_fields <@ array['name','photo_url','category_id']::text[]);

create table public.product_submissions (
  id uuid primary key default gen_random_uuid(),
  product_barcode text not null references public.products(barcode) on delete cascade,
  submitted_by uuid not null references public.profiles(user_id) on delete cascade,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewer_id uuid references public.profiles(user_id) on delete set null,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index product_submissions_status_idx on public.product_submissions(status, created_at desc);
create index product_submissions_user_idx on public.product_submissions(submitted_by, created_at desc);
grant select, insert on public.product_submissions to authenticated;
grant all on public.product_submissions to service_role;
alter table public.product_submissions enable row level security;

create table public.captcha_challenges (
  id uuid primary key default gen_random_uuid(),
  answer_id uuid not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
grant all on public.captcha_challenges to service_role;
alter table public.captcha_challenges enable row level security;

insert into public.user_roles (user_id, role)
select user_id, 'admin' from public.user_roles
where role = 'moderator'
  and not exists (select 1 from public.user_roles where role = 'admin')
order by user_id limit 1;

insert into public.profiles (user_id, nickname)
select u.id, left(split_part(coalesce(u.email, 'user'), '@', 1), 20) || '-' || substr(u.id::text, 1, 6)
from auth.users u
on conflict (user_id) do nothing;

create or replace function public.is_staff(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('moderator','admin'))
$$;
revoke execute on function public.is_staff(uuid) from public, anon;
grant execute on function public.is_staff(uuid) to authenticated, service_role;

create or replace function public.is_member(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('user','moderator','admin'))
    and not exists (select 1 from public.user_controls where user_id = _user_id and blocked)
$$;

create or replace function public.can_edit_catalog(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_member(_user_id) and not exists (
    select 1 from public.user_controls where user_id = _user_id and muted_until is not null and muted_until > now()
  )
$$;
revoke execute on function public.can_edit_catalog(uuid) from public, anon;
grant execute on function public.can_edit_catalog(uuid) to authenticated, service_role;

create or replace function public.can_add_product(_user_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  _limit integer;
  _count integer;
begin
  if not public.can_edit_catalog(_user_id) then return false; end if;
  if public.is_staff(_user_id) then return true; end if;
  select coalesce(
    (select daily_product_limit from public.user_controls where user_id = _user_id),
    (select default_daily_product_limit from public.app_settings where id = true)
  ) into _limit;
  if _limit is null then return true; end if;
  select count(*) into _count from public.products
    where created_by = _user_id and created_at >= date_trunc('day', now());
  return _count < _limit;
end $$;
revoke execute on function public.can_add_product(uuid) from public, anon;
grant execute on function public.can_add_product(uuid) to authenticated, service_role;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  _nickname text;
begin
  _nickname := left(trim(coalesce(new.raw_user_meta_data->>'nickname', split_part(coalesce(new.email, 'user'), '@', 1))), 24);
  if _nickname = '' then _nickname := 'user'; end if;
  if exists (select 1 from public.profiles where lower(nickname) = lower(_nickname)) then
    _nickname := left(_nickname, 16) || '-' || substr(new.id::text, 1, 7);
  end if;
  insert into public.profiles (user_id, nickname) values (new.id, _nickname) on conflict (user_id) do nothing;
  if not exists (select 1 from public.user_roles where role in ('admin','moderator')) then
    insert into public.user_roles (user_id, role) values (new.id, 'admin'), (new.id, 'moderator') on conflict do nothing;
  else
    insert into public.access_requests (user_id, email) values (new.id, new.email) on conflict do nothing;
  end if;
  return new;
end $$;

create or replace function public.approve_member(_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff(auth.uid()) then raise exception 'forbidden'; end if;
  insert into public.user_roles (user_id, role) values (_user_id, 'user') on conflict do nothing;
  delete from public.access_requests where user_id = _user_id;
end $$;

create or replace function public.admin_set_moderator(_user_id uuid, _make_moderator boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if public.has_role(_user_id, 'admin') then raise exception 'cannot change administrator'; end if;
  if _make_moderator then
    delete from public.user_roles where user_id = _user_id and role = 'user';
    insert into public.user_roles (user_id, role) values (_user_id, 'moderator') on conflict do nothing;
    delete from public.access_requests where user_id = _user_id;
  else
    delete from public.user_roles where user_id = _user_id and role = 'moderator';
    insert into public.user_roles (user_id, role) values (_user_id, 'user') on conflict do nothing;
  end if;
end $$;
revoke execute on function public.admin_set_moderator(uuid, boolean) from public, anon;
grant execute on function public.admin_set_moderator(uuid, boolean) to authenticated;

create or replace function public.admin_set_user_controls(
  _user_id uuid, _muted_until timestamptz, _blocked boolean, _daily_product_limit integer
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if public.is_staff(_user_id) then raise exception 'staff cannot be muted or blocked'; end if;
  if _daily_product_limit is not null and _daily_product_limit < 0 then raise exception 'invalid limit'; end if;
  insert into public.user_controls (user_id, muted_until, blocked, daily_product_limit, updated_at)
  values (_user_id, _muted_until, coalesce(_blocked, false), _daily_product_limit, now())
  on conflict (user_id) do update set muted_until = excluded.muted_until,
    blocked = excluded.blocked, daily_product_limit = excluded.daily_product_limit, updated_at = now();
end $$;
revoke execute on function public.admin_set_user_controls(uuid, timestamptz, boolean, integer) from public, anon;
grant execute on function public.admin_set_user_controls(uuid, timestamptz, boolean, integer) to authenticated;

create or replace function public.review_product_submission(_id uuid, _approve boolean, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare _s public.product_submissions;
begin
  if not public.is_staff(auth.uid()) then raise exception 'forbidden'; end if;
  select * into _s from public.product_submissions where id = _id and status = 'pending' for update;
  if not found then raise exception 'submission not found'; end if;
  if _approve then
    update public.products set
      name = case when _s.payload ? 'name' and not ('name' = any(locked_fields)) then coalesce(_s.payload->>'name', '') else name end,
      photo_url = case when _s.payload ? 'photo_url' and not ('photo_url' = any(locked_fields)) then _s.payload->>'photo_url' else photo_url end,
      category_id = case when _s.payload ? 'category_id' and not ('category_id' = any(locked_fields)) then (_s.payload->>'category_id')::uuid else category_id end,
      updated_at = now()
    where barcode = _s.product_barcode;
  end if;
  update public.product_submissions set status = case when _approve then 'approved' else 'rejected' end,
    reviewer_id = auth.uid(), review_note = _note, reviewed_at = now() where id = _id;
end $$;
revoke execute on function public.review_product_submission(uuid, boolean, text) from public, anon;
grant execute on function public.review_product_submission(uuid, boolean, text) to authenticated;

create policy "Read own or staff profiles" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Edit own nickname" on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Read own controls or admin" on public.user_controls for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Read settings" on public.app_settings for select to authenticated using ((select public.is_member((select auth.uid()))));
create policy "Admin updates settings" on public.app_settings for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Read categories" on public.categories for select to authenticated using ((select public.is_member((select auth.uid()))));
create policy "Admin adds categories" on public.categories for insert to authenticated with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admin edits categories" on public.categories for update to authenticated using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admin deletes categories" on public.categories for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Read submissions" on public.product_submissions for select to authenticated
  using (submitted_by = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Submit product edits" on public.product_submissions for insert to authenticated
  with check (submitted_by = (select auth.uid()) and (select public.can_edit_catalog((select auth.uid()))));

drop policy "Own roles" on public.user_roles;
create policy "Own roles" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
drop policy "Own or moderator reads requests" on public.access_requests;
create policy "Own or moderator reads requests" on public.access_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
drop policy "Add products" on public.products;
create policy "Add products" on public.products for insert to authenticated
  with check (created_by = (select auth.uid()) and (select public.can_add_product((select auth.uid()))));
drop policy "Edit products" on public.products;
create policy "Edit products" on public.products for update to authenticated
  using ((select public.is_staff((select auth.uid())))) with check ((select public.is_staff((select auth.uid()))));
drop policy "Moderator deletes products" on public.products;
create policy "Moderator deletes products" on public.products for delete to authenticated using ((select public.is_staff((select auth.uid()))));
drop policy "Add prices" on public.prices;
create policy "Add prices" on public.prices for insert to authenticated
  with check (created_by = (select auth.uid()) and (select public.can_edit_catalog((select auth.uid()))));
drop policy "Moderator deletes prices" on public.prices;
create policy "Moderator deletes prices" on public.prices for delete to authenticated using ((select public.is_staff((select auth.uid()))));
drop policy "Upload photos" on storage.objects;
create policy "Upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid()::text) and (select public.can_edit_catalog((select auth.uid()))));
drop policy "Moderator deletes photos" on storage.objects;
create policy "Moderator deletes photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (select public.is_staff((select auth.uid()))));

insert into public.categories (name) values ('Еда'), ('Непродовольственные товары');
insert into public.categories (name, parent_id)
select x.name, p.id from (values
  ('Вода и напитки'), ('Выпечка'), ('Крупы и макароны'), ('Молочные продукты'),
  ('Мясные продукты'), ('Первые блюда'), ('Овощи и фрукты'), ('Сладости и снеки')
) as x(name) join public.categories p on p.name = 'Еда' and p.parent_id is null;
insert into public.categories (name, parent_id)
select 'Бытовая химия', id from public.categories where name = 'Непродовольственные товары' and parent_id is null;
insert into public.categories (name, parent_id)
select x.name, p.id from (values
  ('Вода и напитки', 'Вода'), ('Вода и напитки', 'Соки и морсы'), ('Вода и напитки', 'Чай и кофе'),
  ('Выпечка', 'Хлеб'), ('Выпечка', 'Булочки и сдоба'),
  ('Крупы и макароны', 'Крупы'), ('Крупы и макароны', 'Макаронные изделия'),
  ('Молочные продукты', 'Молоко'), ('Молочные продукты', 'Кефир и ряженка'), ('Молочные продукты', 'Сметана и творог'), ('Молочные продукты', 'Сыры'), ('Молочные продукты', 'Масло сливочное'), ('Молочные продукты', 'Йогурты и десерты'),
  ('Мясные продукты', 'Мясо охлаждённое'), ('Мясные продукты', 'Птица'), ('Мясные продукты', 'Колбасы и сосиски'),
  ('Первые блюда', 'Готовые супы'), ('Первые блюда', 'Бульоны и суповые наборы'),
  ('Овощи и фрукты', 'Овощи и зелень'), ('Овощи и фрукты', 'Фрукты и ягоды'),
  ('Сладости и снеки', 'Конфеты, шоколад и печенье')
) as x(parent_name, name) join public.categories p on p.name = x.parent_name;
