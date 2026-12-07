-- The rate limit counts a user's jobs in a time window:
--   where user_id = auth.uid() and created_at >= $since
-- (user_id, created_at) serves that range and still serves the own-row lookup,
-- so the single-column user_id index is redundant.
--
-- Also drop truncate, references, and trigger. The previous migration revoked
-- insert, update, and delete. Default privileges still left truncate, which
-- ignores RLS. This statement is its own migration so a database that already
-- applied 20261206181451 still loses those privileges.

revoke all on table public.extraction_jobs from authenticated;
grant select on table public.extraction_jobs to authenticated;

create index extraction_jobs_user_created_idx
  on public.extraction_jobs (user_id, created_at);

drop index public.extraction_jobs_user_id_idx;
