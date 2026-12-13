create index user_category_privileges_category_idx on public.user_category_privileges (category_id, user_id);

alter table public.products add column approval_status text not null default 'pending';
alter table public.products add column approved_by uuid references public.profiles(user_id) on delete set null;
alter table public.products add column approved_at timestamptz;
alter table public.products disable trigger products_validate_required;
alter table public.products disable trigger products_enforce_privileges;
update public.products set approval_status = 'approved', approved_at = created_at where approval_status = 'pending';
alter table public.products enable trigger products_enforce_privileges;
alter table public.products enable trigger products_validate_required;
alter table public.products add constraint products_approval_status_valid check (approval_status in ('pending','approved','rejected'));
create index products_creator_approval_idx on public.products (created_by, approval_status);

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 300),
  read_at timestamptz,
  read_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now()
);
create index support_messages_user_idx on public.support_messages (user_id, created_at desc);
create index support_messages_staff_idx on public.support_messages (read_at, created_at asc);
grant select, insert, delete on public.support_messages to authenticated;
grant all on public.support_messages to service_role;
alter table public.support_messages enable row level security;

create or replace function public.can_submit_support_message(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_member(_user_id) and (select count(*) from public.support_messages where user_id = _user_id) < 3
$$;
revoke execute on function public.can_submit_support_message(uuid) from public, anon;
grant execute on function public.can_submit_support_message(uuid) to authenticated, service_role;

create or replace function public.mark_support_message_read(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_moderate(auth.uid(), 'manage_support') then raise exception 'forbidden'; end if;
  update public.support_messages set read_at = coalesce(read_at, now()), read_by = coalesce(read_by, auth.uid()) where id = _id;
  if not found then raise exception 'message not found'; end if;
end $$;
revoke execute on function public.mark_support_message_read(uuid) from public, anon;
grant execute on function public.mark_support_message_read(uuid) to authenticated;

create or replace function public.review_new_product(_barcode text, _approve boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_moderate(auth.uid(), 'review_submissions') then raise exception 'forbidden'; end if;
  update public.products set approval_status = case when _approve then 'approved' else 'rejected' end,
    approved_by = auth.uid(), approved_at = now(), updated_at = now()
  where barcode = _barcode and approval_status = 'pending';
  if not found then raise exception 'pending product not found'; end if;
end $$;
revoke execute on function public.review_new_product(text, boolean) from public, anon;
grant execute on function public.review_new_product(text, boolean) to authenticated;

create or replace function public.add_product_with_price(
  _barcode text, _name text, _category_id uuid, _quantity_value numeric, _quantity_unit text,
  _price numeric, _address text, _sold_on date, _receipt_url text
) returns text language plpgsql security definer set search_path = public as $$
declare _status text;
begin
  if auth.uid() is null or not public.can_add_product(auth.uid()) then raise exception 'adding products is not allowed'; end if;
  if exists (select 1 from public.products where barcode = trim(_barcode)) then raise exception 'duplicate barcode'; end if;
  if _category_id is not null and not exists (select 1 from public.categories where id = _category_id) then raise exception 'category not found'; end if;
  _status := case when public.can_moderate(auth.uid(), 'review_submissions') then 'approved' else 'pending' end;
  insert into public.products (barcode, name, category_id, quantity_value, quantity_unit, created_by, approval_status, approved_by, approved_at)
  values (trim(_barcode), trim(_name), _category_id, _quantity_value, _quantity_unit, auth.uid(), _status,
    case when _status = 'approved' then auth.uid() else null end, case when _status = 'approved' then now() else null end);
  insert into public.prices (product_barcode, price, address, sold_on, receipt_url, created_by)
  values (trim(_barcode), _price, trim(_address), _sold_on, _receipt_url, auth.uid());
  return _status;
end $$;
revoke execute on function public.add_product_with_price(text, text, uuid, numeric, text, numeric, text, date, text) from public, anon;
grant execute on function public.add_product_with_price(text, text, uuid, numeric, text, numeric, text, date, text) to authenticated;

drop policy "Read products" on public.products;
create policy "Read products" on public.products for select to authenticated using (
  (select public.is_member((select auth.uid()))) and (
    approval_status = 'approved' or created_by = (select auth.uid()) or (select public.can_moderate((select auth.uid()), 'review_submissions'))
  )
);
drop policy "Read prices" on public.prices;
create policy "Read prices" on public.prices for select to authenticated using (
  (select public.is_member((select auth.uid()))) and exists (
    select 1 from public.products p where p.barcode = product_barcode and (
      p.approval_status = 'approved' or p.created_by = (select auth.uid()) or (select public.can_moderate((select auth.uid()), 'review_submissions'))
    )
  )
);

create policy "Read own support messages or staff" on public.support_messages for select to authenticated
  using (user_id = (select auth.uid()) or (select public.can_moderate((select auth.uid()), 'manage_support')));
create policy "Add up to three support messages" on public.support_messages for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.can_submit_support_message((select auth.uid()))));
create policy "Staff deletes read support messages" on public.support_messages for delete to authenticated
  using (read_at is not null and (select public.can_moderate((select auth.uid()), 'manage_support')));
