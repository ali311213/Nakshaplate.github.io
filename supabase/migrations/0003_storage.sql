insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 2097152, array['image/jpeg','image/png','image/webp']);

-- an owner may only add or remove files inside the folder named after their restaurant
create policy media_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'media' and exists (select 1 from public.restaurant_members m
    where m.user_id = auth.uid() and m.role = 'owner' and m.restaurant_id::text = split_part(name, '/', 1)));
create policy media_delete on storage.objects for delete to authenticated using (
  bucket_id = 'media' and exists (select 1 from public.restaurant_members m
    where m.user_id = auth.uid() and m.role = 'owner' and m.restaurant_id::text = split_part(name, '/', 1)));
