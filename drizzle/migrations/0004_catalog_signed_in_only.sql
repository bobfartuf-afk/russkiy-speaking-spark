drop policy "Read products" on public.products;
revoke select on public.products from anon;
create policy "Read products" on public.products for select to authenticated using ((select auth.uid()) is not null);
drop policy "Read photos" on storage.objects;
create policy "Read photos" on storage.objects for select to authenticated using (bucket_id = 'photos' and (select auth.uid()) is not null);