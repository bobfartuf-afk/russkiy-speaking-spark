create table public.user_privileges (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  review_submissions boolean not null default true,
  edit_products boolean not null default true,
  lock_product_fields boolean not null default true,
  manage_categories boolean not null default false,
  manage_support boolean not null default true,
  delete_products boolean not null default false,
  delete_prices boolean not null default false,
  delete_files boolean not null default false,
  all_categories boolean not null default true,
  editable_fields text[] not null default array['name','photo_url','category_id','quantity']::text[],
  updated_at timestamptz not null default now(),
  constraint user_privileges_fields_allowed check (editable_fields <@ array['name','photo_url','category_id','quantity']::text[])
);
grant select on public.user_privileges to authenticated;
grant all on public.user_privileges to service_role;
alter table public.user_privileges enable row level security;

create table public.user_category_privileges (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  primary key (user_id, category_id)
);
grant select on public.user_category_privileges to authenticated;
grant all on public.user_category_privileges to service_role;
alter table public.user_category_privileges enable row level security;

insert into public.user_privileges (user_id)
select user_id from public.user_roles where role = 'moderator'
on conflict (user_id) do nothing;

create or replace function public.can_moderate(_user_id uuid, _permission text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare _p public.user_privileges;
begin
  if public.has_role(_user_id, 'admin') then return true; end if;
  if not public.has_role(_user_id, 'moderator') then return false; end if;
  select * into _p from public.user_privileges where user_id = _user_id;
  if not found then return false; end if;
  return case _permission
    when 'review_submissions' then _p.review_submissions
    when 'edit_products' then _p.edit_products
    when 'lock_product_fields' then _p.lock_product_fields
    when 'manage_categories' then _p.manage_categories
    when 'manage_support' then _p.manage_support
    when 'delete_products' then _p.delete_products
    when 'delete_prices' then _p.delete_prices
    when 'delete_files' then _p.delete_files
    else false
  end;
end $$;
revoke execute on function public.can_moderate(uuid, text) from public, anon;
grant execute on function public.can_moderate(uuid, text) to authenticated, service_role;

create or replace function public.can_edit_product_category(_user_id uuid, _category_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare _p public.user_privileges;
begin
  if public.has_role(_user_id, 'admin') then return true; end if;
  if not public.can_moderate(_user_id, 'edit_products') then return false; end if;
  select * into _p from public.user_privileges where user_id = _user_id;
  if _p.all_categories then return true; end if;
  if _category_id is null then return false; end if;
  return exists (
    with recursive ancestors as (
      select id, parent_id from public.categories where id = _category_id
      union all
      select c.id, c.parent_id from public.categories c join ancestors a on a.parent_id = c.id
    )
    select 1 from public.user_category_privileges ucp
    join ancestors a on a.id = ucp.category_id
    where ucp.user_id = _user_id
  );
end $$;
revoke execute on function public.can_edit_product_category(uuid, uuid) from public, anon;
grant execute on function public.can_edit_product_category(uuid, uuid) to authenticated, service_role;

create or replace function public.enforce_product_privileges()
returns trigger language plpgsql security definer set search_path = public as $$
declare _p public.user_privileges;
declare _data_changed boolean;
begin
  if public.has_role(auth.uid(), 'admin') then return new; end if;
  if not public.has_role(auth.uid(), 'moderator') then raise exception 'forbidden'; end if;
  select * into _p from public.user_privileges where user_id = auth.uid();
  if not found then raise exception 'forbidden'; end if;
  if new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then raise exception 'system fields cannot be changed'; end if;
  if new.locked_fields is distinct from old.locked_fields and not _p.lock_product_fields then raise exception 'locking fields is not allowed'; end if;
  _data_changed := new.name is distinct from old.name or new.photo_url is distinct from old.photo_url
    or new.category_id is distinct from old.category_id or new.quantity_value is distinct from old.quantity_value
    or new.quantity_unit is distinct from old.quantity_unit;
  if _data_changed then
    if not _p.edit_products then raise exception 'editing products is not allowed'; end if;
    if not public.can_edit_product_category(auth.uid(), old.category_id) or not public.can_edit_product_category(auth.uid(), new.category_id) then raise exception 'category is not allowed'; end if;
    if new.name is distinct from old.name and not ('name' = any(_p.editable_fields)) then raise exception 'name is not allowed'; end if;
    if new.photo_url is distinct from old.photo_url and not ('photo_url' = any(_p.editable_fields)) then raise exception 'photo is not allowed'; end if;
    if new.category_id is distinct from old.category_id and not ('category_id' = any(_p.editable_fields)) then raise exception 'category is not allowed'; end if;
    if (new.quantity_value is distinct from old.quantity_value or new.quantity_unit is distinct from old.quantity_unit) and not ('quantity' = any(_p.editable_fields)) then raise exception 'quantity is not allowed'; end if;
  end if;
  return new;
end $$;
create trigger products_enforce_privileges before update on public.products
for each row execute function public.enforce_product_privileges();

create or replace function public.admin_set_moderator(_user_id uuid, _make_moderator boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if public.has_role(_user_id, 'admin') then raise exception 'cannot change administrator'; end if;
  if _make_moderator then
    delete from public.user_roles where user_id = _user_id and role = 'user';
    insert into public.user_roles (user_id, role) values (_user_id, 'moderator') on conflict do nothing;
    insert into public.user_privileges (user_id) values (_user_id) on conflict (user_id) do nothing;
    delete from public.access_requests where user_id = _user_id;
  else
    delete from public.user_roles where user_id = _user_id and role = 'moderator';
    insert into public.user_roles (user_id, role) values (_user_id, 'user') on conflict do nothing;
  end if;
end $$;
revoke execute on function public.admin_set_moderator(uuid, boolean) from public, anon;
grant execute on function public.admin_set_moderator(uuid, boolean) to authenticated;

create or replace function public.admin_set_user_privileges(
  _user_id uuid, _review_submissions boolean, _edit_products boolean, _lock_product_fields boolean,
  _manage_categories boolean, _manage_support boolean, _delete_products boolean, _delete_prices boolean,
  _delete_files boolean, _all_categories boolean, _editable_fields text[], _category_ids uuid[]
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  if public.has_role(_user_id, 'admin') or not public.has_role(_user_id, 'moderator') then raise exception 'target must be a moderator'; end if;
  if not (_editable_fields <@ array['name','photo_url','category_id','quantity']::text[]) then raise exception 'invalid fields'; end if;
  if exists (select 1 from unnest(_category_ids) as selected(id) left join public.categories c on c.id = selected.id where c.id is null) then raise exception 'invalid category'; end if;
  insert into public.user_privileges (user_id, review_submissions, edit_products, lock_product_fields, manage_categories, manage_support, delete_products, delete_prices, delete_files, all_categories, editable_fields, updated_at)
  values (_user_id, _review_submissions, _edit_products, _lock_product_fields, _manage_categories, _manage_support, _delete_products, _delete_prices, _delete_files, _all_categories, _editable_fields, now())
  on conflict (user_id) do update set review_submissions = excluded.review_submissions, edit_products = excluded.edit_products,
    lock_product_fields = excluded.lock_product_fields, manage_categories = excluded.manage_categories, manage_support = excluded.manage_support,
    delete_products = excluded.delete_products, delete_prices = excluded.delete_prices, delete_files = excluded.delete_files,
    all_categories = excluded.all_categories, editable_fields = excluded.editable_fields, updated_at = now();
  delete from public.user_category_privileges where user_id = _user_id;
  if not _all_categories then
    insert into public.user_category_privileges (user_id, category_id) select _user_id, id from unnest(_category_ids) as selected(id);
  end if;
end $$;
revoke execute on function public.admin_set_user_privileges(uuid, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean, text[], uuid[]) from public, anon;
grant execute on function public.admin_set_user_privileges(uuid, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean, text[], uuid[]) to authenticated;

create or replace function public.review_product_submission(_id uuid, _approve boolean, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare _s public.product_submissions;
begin
  if not public.can_moderate(auth.uid(), 'review_submissions') then raise exception 'forbidden'; end if;
  select * into _s from public.product_submissions where id = _id and status = 'pending' for update;
  if not found then raise exception 'submission not found'; end if;
  if _approve then
    update public.products set
      name = case when _s.payload ? 'name' and not ('name' = any(locked_fields)) then coalesce(_s.payload->>'name', '') else name end,
      photo_url = case when _s.payload ? 'photo_url' and not ('photo_url' = any(locked_fields)) then _s.payload->>'photo_url' else photo_url end,
      category_id = case when _s.payload ? 'category_id' and not ('category_id' = any(locked_fields)) then (_s.payload->>'category_id')::uuid else category_id end,
      quantity_value = case when _s.payload ? 'quantity_value' and not ('quantity' = any(locked_fields)) then nullif(_s.payload->>'quantity_value', '')::numeric else quantity_value end,
      quantity_unit = case when _s.payload ? 'quantity_unit' and not ('quantity' = any(locked_fields)) then _s.payload->>'quantity_unit' else quantity_unit end,
      updated_at = now()
    where barcode = _s.product_barcode;
  end if;
  update public.product_submissions set status = case when _approve then 'approved' else 'rejected' end,
    reviewer_id = auth.uid(), review_note = _note, reviewed_at = now() where id = _id;
end $$;
revoke execute on function public.review_product_submission(uuid, boolean, text) from public, anon;
grant execute on function public.review_product_submission(uuid, boolean, text) to authenticated;

drop policy "Edit products" on public.products;
create policy "Edit products" on public.products for update to authenticated
  using ((select public.can_moderate((select auth.uid()), 'edit_products')) or (select public.can_moderate((select auth.uid()), 'lock_product_fields')))
  with check ((select public.can_moderate((select auth.uid()), 'edit_products')) or (select public.can_moderate((select auth.uid()), 'lock_product_fields')));
drop policy "Admin deletes products" on public.products;
create policy "Privileged users delete products" on public.products for delete to authenticated using ((select public.can_moderate((select auth.uid()), 'delete_products')));
drop policy "Admin deletes prices" on public.prices;
create policy "Privileged users delete prices" on public.prices for delete to authenticated using ((select public.can_moderate((select auth.uid()), 'delete_prices')));
drop policy "Admin deletes photos" on storage.objects;
create policy "Privileged users delete photos" on storage.objects for delete to authenticated using (bucket_id = 'photos' and (select public.can_moderate((select auth.uid()), 'delete_files')));

drop policy "Admin adds categories" on public.categories;
create policy "Privileged users add categories" on public.categories for insert to authenticated with check ((select public.can_moderate((select auth.uid()), 'manage_categories')));
drop policy "Admin edits categories" on public.categories;
create policy "Privileged users edit categories" on public.categories for update to authenticated using ((select public.can_moderate((select auth.uid()), 'manage_categories'))) with check ((select public.can_moderate((select auth.uid()), 'manage_categories')));
drop policy "Admin deletes categories" on public.categories;
create policy "Privileged users delete categories" on public.categories for delete to authenticated using ((select public.can_moderate((select auth.uid()), 'manage_categories')));

create policy "Read own privileges or admin" on public.user_privileges for select to authenticated using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Read own category privileges or admin" on public.user_category_privileges for select to authenticated using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
