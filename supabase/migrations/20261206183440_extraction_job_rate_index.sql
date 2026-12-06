-- The rate limit counts a user's jobs in a time window:
--   where user_id = auth.uid() and created_at >= $since
-- (user_id, created_at) serves that range and still serves the own-row lookup,
-- so the single-column user_id index is redundant.

create index extraction_jobs_user_created_idx
  on public.extraction_jobs (user_id, created_at);

drop index public.extraction_jobs_user_id_idx;
