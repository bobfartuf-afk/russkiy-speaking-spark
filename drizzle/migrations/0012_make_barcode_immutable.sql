create or replace function public.preserve_product_barcode()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if new.barcode is distinct from old.barcode then
    raise exception 'product barcode is immutable';
  end if;
  return new;
end $$;
drop trigger if exists products_preserve_barcode on public.products;
create trigger products_preserve_barcode before update on public.products
for each row execute function public.preserve_product_barcode();