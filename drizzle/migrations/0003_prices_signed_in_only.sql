drop policy "Read prices" on public.prices;
revoke select on public.prices from anon;
create policy "Read prices" on public.prices for select to authenticated using ((select auth.uid()) is not null);