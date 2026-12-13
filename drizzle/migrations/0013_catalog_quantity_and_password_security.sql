alter table public.app_settings
  add column password_change_delay_days integer not null default 3,
  add column email_sender_name text not null default 'Ценник',
  add column email_address text,
  add column email_domain text;
alter table public.app_settings
  add constraint app_settings_password_delay_valid check (password_change_delay_days between 1 and 30),
  add constraint app_settings_sender_name_valid check (length(trim(email_sender_name)) between 1 and 80);

alter table public.products add column quantity_value numeric;
alter table public.products add column quantity_unit text;
alter table public.products drop constraint if exists products_locked_fields_allowed;
alter table public.products add constraint products_locked_fields_allowed
  check (locked_fields <@ array['name','photo_url','category_id','quantity']::text[]);
alter table public.products add constraint products_quantity_unit_allowed
  check (quantity_unit is null or quantity_unit in ('г','кг','мл','л','Вт','кВт'));
alter table public.products add constraint products_quantity_value_positive
  check (quantity_value is null or quantity_value > 0);

create table public.password_change_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  password_ciphertext text not null,
  code_hash text not null,
  attempts integer not null default 0,
  delay_days integer not null default 3 check (delay_days between 1 and 30),
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  apply_after timestamptz,
  applied_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create index password_change_due_idx on public.password_change_requests (apply_after) where applied_at is null;
create index password_change_user_idx on public.password_change_requests (user_id, created_at desc);
grant all on public.password_change_requests to service_role;
alter table public.password_change_requests enable row level security;

create or replace function public.validate_product_required_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if length(trim(new.barcode)) = 0 then raise exception 'barcode is required'; end if;
  if new.quantity_value is null or new.quantity_value <= 0 then raise exception 'quantity is required'; end if;
  if new.quantity_unit is null or new.quantity_unit not in ('г','кг','мл','л','Вт','кВт') then raise exception 'quantity unit is required'; end if;
  return new;
end $$;
create trigger products_validate_required before insert or update on public.products
for each row execute function public.validate_product_required_fields();

create or replace function public.validate_price_required_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.price is null or new.price <= 0 then raise exception 'price is required'; end if;
  if new.sold_on is null then raise exception 'receipt date is required'; end if;
  if new.address is null or length(trim(new.address)) = 0 then raise exception 'address is required'; end if;
  if new.receipt_url is null or length(trim(new.receipt_url)) = 0 then raise exception 'receipt is required'; end if;
  return new;
end $$;
create trigger prices_validate_required before insert or update on public.prices
for each row execute function public.validate_price_required_fields();

insert into public.categories (name, sort_order)
select 'Электроника', 30 where not exists (select 1 from public.categories where parent_id is null and lower(name) = lower('Электроника'));
insert into public.categories (name, parent_id, sort_order)
select x.name, p.id, x.sort_order
from (values
  ('Смартфоны и планшеты', 10),
  ('Ноутбуки и компьютеры', 20),
  ('Телевизоры и аудио', 30),
  ('Бытовая техника', 40),
  ('Электроинструменты', 50)
) as x(name, sort_order)
join public.categories p on p.parent_id is null and p.name = 'Электроника'
where not exists (select 1 from public.categories c where c.parent_id = p.id and lower(c.name) = lower(x.name));
