drop policy "Moderator deletes products" on public.products;
create policy "Admin deletes products" on public.products for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
drop policy "Moderator deletes prices" on public.prices;
create policy "Admin deletes prices" on public.prices for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
drop policy "Moderator deletes photos" on storage.objects;
create policy "Admin deletes photos" on storage.objects for delete to authenticated using (bucket_id = 'photos' and (select public.has_role((select auth.uid()), 'admin')));