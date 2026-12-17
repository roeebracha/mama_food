begin;

select no_plan();

-- Both auth trigger functions are SECURITY DEFINER trigger functions.
select is(
  (select p.prorettype::regtype::text from pg_proc p where p.oid = 'public.handle_new_user()'::regprocedure),
  'trigger',
  'handle_new_user returns trigger'
);
select is(
  (select p.prosecdef from pg_proc p where p.oid = 'public.handle_new_user()'::regprocedure),
  true,
  'handle_new_user is security definer'
);
select is(
  (select p.prorettype::regtype::text from pg_proc p where p.oid = 'public.sync_profile_identity()'::regprocedure),
  'trigger',
  'sync_profile_identity returns trigger'
);
select is(
  (select p.prosecdef from pg_proc p where p.oid = 'public.sync_profile_identity()'::regprocedure),
  true,
  'sync_profile_identity is security definer'
);

-- The anon key is in the phone binary.
select ok(
  not has_function_privilege('anon', 'public.handle_new_user()', 'EXECUTE'),
  'anon cannot execute handle_new_user'
);
select ok(
  not has_function_privilege('anon', 'public.sync_profile_identity()', 'EXECUTE'),
  'anon cannot execute sync_profile_identity'
);

select ok(
  not has_function_privilege('authenticated', 'public.handle_new_user()', 'EXECUTE'),
  'authenticated cannot execute handle_new_user'
);
select ok(
  not has_function_privilege('authenticated', 'public.sync_profile_identity()', 'EXECUTE'),
  'authenticated cannot execute sync_profile_identity'
);

-- PUBLIC holds no EXECUTE either, so no role inherits it.
select is(
  (
    select count(*)
    from pg_proc p,
      aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as a
    where p.oid in ('public.handle_new_user()'::regprocedure, 'public.sync_profile_identity()'::regprocedure)
      and a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  ),
  0::bigint,
  'PUBLIC cannot execute either auth trigger function'
);

-- Auth still runs the triggers.
select ok(
  has_function_privilege('supabase_auth_admin', 'public.handle_new_user()', 'EXECUTE'),
  'supabase_auth_admin can still execute handle_new_user'
);
select ok(
  has_function_privilege('supabase_auth_admin', 'public.sync_profile_identity()', 'EXECUTE'),
  'supabase_auth_admin can still execute sync_profile_identity'
);

select is(
  (
    select count(*)
    from pg_trigger t
    where (t.tgname = 'on_auth_user_created' and t.tgrelid = 'auth.users'::regclass
        and t.tgfoid = 'public.handle_new_user()'::regprocedure and t.tgenabled <> 'D')
       or (t.tgname = 'on_auth_identity_created' and t.tgrelid = 'auth.identities'::regclass
        and t.tgfoid = 'public.sync_profile_identity()'::regprocedure and t.tgenabled <> 'D')
  ),
  2::bigint,
  'both auth triggers are still attached and enabled'
);

-- Signup still creates the profile and copies the identity.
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
  '44444444-4444-4444-8444-444444444444',
  'authenticated',
  'authenticated',
  'trigger@example.com',
  '',
  now(),
  '{"provider":"google","providers":["google"]}'::jsonb,
  '{}'::jsonb,
  now(),
  now(),
  '',
  '',
  '',
  ''
);

insert into auth.identities (
  provider_id,
  user_id,
  identity_data,
  provider,
  last_sign_in_at,
  created_at,
  updated_at
) values (
  'trigger-sub',
  '44444444-4444-4444-8444-444444444444',
  '{"sub":"trigger-sub"}'::jsonb,
  'google',
  now(),
  now(),
  now()
);

select is(
  (select count(*) from public.profiles where id = '44444444-4444-4444-8444-444444444444'),
  1::bigint,
  'a signup still creates the profile after the revoke'
);

select is(
  (select provider_subject from public.profiles where id = '44444444-4444-4444-8444-444444444444'),
  'trigger-sub',
  'the identity trigger still copies the subject after the revoke'
);

select finish();

rollback;
