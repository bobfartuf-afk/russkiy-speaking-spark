drop policy "Edit products" on public.products;
create policy "Edit products" on public.products for update to authenticated
  using (created_by = (select auth.uid()) or (select public.has_role((select auth.uid()), 'moderator')))
  with check (created_by = (select auth.uid()) or (select public.has_role((select auth.uid()), 'moderator')));
drop policy "Upload photos" on storage.objects;
create policy "Upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid()::text));