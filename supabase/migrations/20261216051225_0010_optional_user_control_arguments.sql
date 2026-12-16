create or replace function public.admin_set_user_controls(
  _user_id uuid, _muted_until timestamptz default null, _blocked boolean default false, _daily_product_limit integer default null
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