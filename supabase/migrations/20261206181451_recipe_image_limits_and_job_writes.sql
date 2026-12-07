-- Tester limits for recipe photos, and extraction jobs that the client role cannot write.
-- The bucket row was created in 20261206100000. That filename sorts before save_recipe
-- and stays there: renaming it would change the version already recorded in
-- supabase_migrations.schema_migrations. See ADR-019.
--
-- JPEG only. apps/mobile compresses with expo-image-manipulator (SaveFormat.JPEG)
-- and PUTs content-type image/jpeg. PNG and HEIC are converted before upload.
-- 5242880 bytes is 5 MiB, above a 1600px quality-0.7 JPEG and under the project cap.

update storage.buckets
set
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg']::text[]
where id = 'recipe-images';

-- authenticated may read their own jobs. Insert, update, and delete are the
-- service role, because a user JWT cannot be told apart from a direct PostgREST call.
drop policy extraction_jobs_own on public.extraction_jobs;

create policy extraction_jobs_select_own
on public.extraction_jobs
for select
to authenticated
using ((select auth.uid()) = user_id);

revoke insert, update, delete on table public.extraction_jobs from authenticated;

grant select, insert, update, delete on table public.extraction_jobs to service_role;
