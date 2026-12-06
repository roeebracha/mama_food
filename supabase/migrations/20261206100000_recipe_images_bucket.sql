-- Private bucket. Objects live at users/{uid}/... and RLS checks that prefix.
-- The API never stores a public URL. See ADR-004 and ADR-015.

insert into storage.buckets (id, name, public)
values ('recipe-images', 'recipe-images', false);

create policy recipe_images_select
on storage.objects
for select
to authenticated
using (
  bucket_id = 'recipe-images'
  and (storage.foldername(name))[1] = 'users'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

create policy recipe_images_insert
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'recipe-images'
  and (storage.foldername(name))[1] = 'users'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

create policy recipe_images_update
on storage.objects
for update
to authenticated
using (
  bucket_id = 'recipe-images'
  and (storage.foldername(name))[1] = 'users'
  and (storage.foldername(name))[2] = (select auth.uid())::text
)
with check (
  bucket_id = 'recipe-images'
  and (storage.foldername(name))[1] = 'users'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

create policy recipe_images_delete
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'recipe-images'
  and (storage.foldername(name))[1] = 'users'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);
