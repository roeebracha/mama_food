begin;

select no_plan();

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

select is(
  (select count(*) from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  1::bigint,
  'the auth trigger still inserts the profile'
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
  'google-sub',
  '11111111-1111-4111-8111-111111111111',
  '{"sub":"google-sub"}'::jsonb,
  'google',
  now(),
  now(),
  now()
);

select is(
  (select provider from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'google',
  'the identity trigger still copies the provider'
);

select is(
  (select provider_subject from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'google-sub',
  'the identity trigger still copies the subject'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
set local role authenticated;

update public.profiles
set display_name = 'מאמא'
where id = '11111111-1111-4111-8111-111111111111';

select is(
  (select display_name from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'מאמא',
  'A can update their own display name'
);

select throws_ok(
  $$ update public.profiles set provider = 'apple' where id = '11111111-1111-4111-8111-111111111111' $$,
  '42501',
  null,
  'A cannot update provider'
);

select throws_ok(
  $$ update public.profiles set provider_subject = 'other' where id = '11111111-1111-4111-8111-111111111111' $$,
  '42501',
  null,
  'A cannot update provider_subject'
);

select throws_ok(
  $$ update public.profiles set id = '33333333-3333-4333-8333-333333333333' where id = '11111111-1111-4111-8111-111111111111' $$,
  '42501',
  null,
  'A cannot update id'
);

select throws_ok(
  $$ insert into public.profiles (id) values ('33333333-3333-4333-8333-333333333333') $$,
  '42501',
  null,
  'A cannot insert a profile'
);

select throws_ok(
  $$ delete from public.profiles where id = '11111111-1111-4111-8111-111111111111' $$,
  '42501',
  null,
  'A cannot delete a profile'
);

select finish();

rollback;
