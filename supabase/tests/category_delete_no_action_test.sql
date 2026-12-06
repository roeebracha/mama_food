begin;

select no_plan();

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-4111-8111-111111111111',
  'authenticated', 'authenticated', 'a@example.com', '', now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
  now(), now(), '', '', '', ''
);

insert into public.categories (id, user_id, name, sort_order) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111', 'בשימוש', 0),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '11111111-1111-4111-8111-111111111111', 'פנויה', 1);

insert into public.recipes (id, user_id, title, source_type) values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '11111111-1111-4111-8111-111111111111',
  'חמין',
  'manual'
);

insert into public.recipe_categories (recipe_id, category_id) values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
set local role authenticated;

select throws_ok(
  $$ delete from public.categories where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' $$,
  '23503',
  null,
  'deleting a category in use fails'
);

select is(
  (select count(*) from public.categories where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  1::bigint,
  'the category in use is still there'
);

delete from public.categories where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

select is(
  (select count(*) from public.categories where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  0::bigint,
  'an unused category can be deleted'
);

reset role;

select lives_ok(
  $$ delete from auth.users where id = '11111111-1111-4111-8111-111111111111' $$,
  'deleting the auth user succeeds while a recipe still uses a category'
);

select is(
  (select count(*) from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'the profile is gone'
);
select is(
  (select count(*) from public.categories where user_id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'the categories are gone'
);
select is(
  (select count(*) from public.recipes where user_id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'the recipes are gone'
);
select is(
  (select count(*) from public.recipe_categories where recipe_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0::bigint,
  'the recipe category links are gone'
);

select finish();

rollback;
