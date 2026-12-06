begin;

select no_plan();

select has_index(
  'public',
  'extraction_jobs',
  'extraction_jobs_user_created_idx',
  'extraction jobs are indexed by user and created_at'
);
select hasnt_index(
  'public',
  'extraction_jobs',
  'extraction_jobs_user_id_idx',
  'the single-column user index was replaced'
);

select ok(
  has_table_privilege('authenticated', 'public.extraction_jobs', 'SELECT'),
  'authenticated can select extraction jobs'
);
select ok(
  not has_table_privilege('authenticated', 'public.extraction_jobs', 'INSERT'),
  'authenticated cannot insert extraction jobs'
);
select ok(
  not has_table_privilege('authenticated', 'public.extraction_jobs', 'UPDATE'),
  'authenticated cannot update extraction jobs'
);
select ok(
  not has_table_privilege('authenticated', 'public.extraction_jobs', 'DELETE'),
  'authenticated cannot delete extraction jobs'
);
select ok(
  not has_table_privilege('authenticated', 'public.extraction_jobs', 'TRUNCATE'),
  'authenticated cannot truncate extraction jobs'
);
select ok(
  not has_table_privilege('authenticated', 'public.extraction_jobs', 'REFERENCES'),
  'authenticated has no references privilege on extraction jobs'
);
select ok(
  not has_table_privilege('authenticated', 'public.extraction_jobs', 'TRIGGER'),
  'authenticated has no trigger privilege on extraction jobs'
);
select ok(
  not has_table_privilege('anon', 'public.extraction_jobs', 'SELECT'),
  'anon cannot read extraction jobs'
);
select ok(
  has_table_privilege('service_role', 'public.extraction_jobs', 'INSERT')
  and has_table_privilege('service_role', 'public.extraction_jobs', 'UPDATE')
  and has_table_privilege('service_role', 'public.extraction_jobs', 'DELETE'),
  'service role can write extraction jobs'
);

select is(
  (
    select count(*)
    from pg_policies
    where schemaname = 'public'
      and tablename = 'extraction_jobs'
      and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
  ),
  0::bigint,
  'extraction jobs have no client write policy'
);

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token
) values (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-4111-8111-111111111111',
  'authenticated',
  'authenticated',
  'a@example.com',
  '',
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{}'::jsonb,
  now(),
  now(),
  '',
  '',
  '',
  ''
);

set local role service_role;

select lives_ok(
  $$ insert into public.extraction_jobs (user_id, status, source_type, source_path)
     values (
       '11111111-1111-4111-8111-111111111111',
       'queued',
       'photo',
       'users/11111111-1111-4111-8111-111111111111/note.jpg'
     ) $$,
  'service role can insert an extraction job for the caller'
);

select lives_ok(
  $$ update public.extraction_jobs
     set status = 'processing'
     where user_id = '11111111-1111-4111-8111-111111111111' $$,
  'service role can update that job'
);

reset role;

select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
set local role authenticated;

select is(
  (select status::text from public.extraction_jobs),
  'processing',
  'the caller can read the job the service role wrote'
);

select * from finish();
rollback;
