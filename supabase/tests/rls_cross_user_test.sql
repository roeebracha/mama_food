-- Cross-user writes that rls_own_rows_test.sql does not already assert.
-- extraction_jobs inserts and updates are service-role only. An authenticated
-- user can select their own rows and cannot write. Those grants are asserted
-- in extraction_jobs_server_write_test.sql and rls_own_rows_test.sql. This
-- file only checks that anon cannot read the table. B's read of A's job is
-- `B cannot read A extraction jobs` in rls_own_rows_test.sql.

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
) values
  (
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
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '22222222-2222-4222-8222-222222222222',
    'authenticated',
    'authenticated',
    'b@example.com',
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

insert into public.categories (id, user_id, name, sort_order)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111', 'של סבתא', 0),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '22222222-2222-4222-8222-222222222222', 'של ב', 0);

insert into public.recipes (id, user_id, title, source_type)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'חמין', 'handwritten'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', '22222222-2222-4222-8222-222222222222', 'לפני', 'manual');

insert into public.ingredients (id, recipe_id, position, quantity, unit, name)
values (
  '12121212-1212-4121-8121-121212121212',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  1,
  500,
  'גרם',
  'שעועית'
);

insert into public.steps (id, recipe_id, "order", text)
values (
  '13131313-1313-4131-8131-131313131313',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  1,
  'מבשלים לילה שלם.'
);

insert into public.recipe_categories (recipe_id, category_id)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

insert into public.recipe_images (id, recipe_id, path)
values (
  '14141414-1414-4141-8141-141414141414',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'users/11111111-1111-4111-8111-111111111111/note.jpg'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
set local role authenticated;

with updated as (
  update public.recipes set title = 'של ב'
  where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  returning 1
)
select is((select count(*) from updated), 1::bigint, 'B can update their own recipe');

with updated as (
  update public.recipes set title = 'גנוב'
  where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  returning 1
)
select is((select count(*) from updated), 0::bigint, 'B cannot retitle A recipe');

with deleted as (
  delete from public.recipes where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' returning 1
)
select is((select count(*) from deleted), 0::bigint, 'B cannot delete A recipe');

with updated as (
  update public.categories set name = 'גנוב'
  where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  returning 1
)
select is((select count(*) from updated), 0::bigint, 'B cannot rename A category');

select throws_ok(
  $$ insert into public.categories (user_id, name)
     values ('11111111-1111-4111-8111-111111111111', 'גנוב') $$,
  '42501',
  NULL,
  'B cannot insert a category as A'
);

with updated as (
  update public.ingredients set name = 'גנוב'
  where id = '12121212-1212-4121-8121-121212121212'
  returning 1
)
select is((select count(*) from updated), 0::bigint, 'B cannot rename A ingredient');

with updated as (
  update public.ingredients set recipe_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  where id = '12121212-1212-4121-8121-121212121212'
  returning 1
)
select is((select count(*) from updated), 0::bigint, 'B cannot move A ingredient onto their recipe');

with deleted as (
  delete from public.ingredients where id = '12121212-1212-4121-8121-121212121212' returning 1
)
select is((select count(*) from deleted), 0::bigint, 'B cannot delete A ingredient');

with updated as (
  update public.steps set text = 'גנוב'
  where id = '13131313-1313-4131-8131-131313131313'
  returning 1
)
select is((select count(*) from updated), 0::bigint, 'B cannot rewrite A step');

with deleted as (
  delete from public.steps where id = '13131313-1313-4131-8131-131313131313' returning 1
)
select is((select count(*) from deleted), 0::bigint, 'B cannot delete A step');

with updated as (
  update public.recipe_images set path = 'users/22222222-2222-4222-8222-222222222222/stolen.jpg'
  where id = '14141414-1414-4141-8141-141414141414'
  returning 1
)
select is((select count(*) from updated), 0::bigint, 'B cannot retarget A image path');

with deleted as (
  delete from public.recipe_images where id = '14141414-1414-4141-8141-141414141414' returning 1
)
select is((select count(*) from deleted), 0::bigint, 'B cannot delete A image row');

with deleted as (
  delete from public.recipe_categories
  where recipe_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  returning 1
)
select is((select count(*) from deleted), 0::bigint, 'B cannot unlink A category');

select throws_ok(
  $$ insert into public.recipe_categories (recipe_id, category_id)
     values (
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
     ) $$,
  '42501',
  NULL,
  'B cannot label A recipe with their own category'
);

select throws_ok(
  $$ insert into public.recipe_categories (recipe_id, category_id)
     values (
       'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
       'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
     ) $$,
  '42501',
  NULL,
  'B cannot attach A category to their recipe'
);

-- The updates above never see A's row, so they only exercise USING.
-- This one sees B's own ingredient and tries to point it at A's recipe,
-- which is what WITH CHECK is for.

select lives_ok(
  $$ insert into public.ingredients (id, recipe_id, position, name)
     values (
       '15151515-1515-4151-8151-151515151515',
       'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
       1,
       'בצל'
     ) $$,
  'B can add an ingredient to their own recipe'
);

select throws_ok(
  $$ update public.ingredients
     set recipe_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     where id = '15151515-1515-4151-8151-151515151515' $$,
  '42501',
  NULL,
  'B cannot move their ingredient onto A recipe'
);

reset role;

select is(
  (select title from public.recipes where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'חמין',
  'A recipe title survived B'
);
select is(
  (select name from public.ingredients where id = '12121212-1212-4121-8121-121212121212'),
  'שעועית',
  'A ingredient survived B'
);
select is(
  (select text from public.steps where id = '13131313-1313-4131-8131-131313131313'),
  'מבשלים לילה שלם.',
  'A step survived B'
);
select is(
  (select path from public.recipe_images where id = '14141414-1414-4141-8141-141414141414'),
  'users/11111111-1111-4111-8111-111111111111/note.jpg',
  'A image path survived B'
);
select is(
  (select count(*) from public.recipe_categories where recipe_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  1::bigint,
  'A category link survived B'
);
select is(
  (select name from public.categories where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  'של סבתא',
  'A category name survived B'
);

-- Storage. A stores an object, then B tries to read it by the exact path and
-- to rename it into B's prefix. Direct DELETE is rejected by Storage itself;
-- that policy is asserted in storage_rls_test.sql.

select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
set local role authenticated;

select lives_ok(
  $$
    insert into storage.objects (bucket_id, name)
    values (
      'recipe-images',
      'users/11111111-1111-4111-8111-111111111111/note.jpg'
    )
  $$,
  'A stores an object under their prefix'
);

select throws_ok(
  $$
    update storage.objects
    set name = 'users/22222222-2222-4222-8222-222222222222/stolen.jpg'
    where bucket_id = 'recipe-images'
      and name = 'users/11111111-1111-4111-8111-111111111111/note.jpg'
  $$,
  '42501',
  NULL,
  'A cannot move their object under B'
);

reset role;
select set_config(
  'request.jwt.claims',
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
set local role authenticated;

select is(
  (
    select count(*)
    from storage.objects
    where bucket_id = 'recipe-images'
      and name = 'users/11111111-1111-4111-8111-111111111111/note.jpg'
  ),
  0::bigint,
  'B cannot read A object by its exact path'
);

with updated as (
  update storage.objects
  set name = 'users/22222222-2222-4222-8222-222222222222/stolen.jpg'
  where bucket_id = 'recipe-images'
    and name = 'users/11111111-1111-4111-8111-111111111111/note.jpg'
  returning 1
)
select is((select count(*) from updated), 0::bigint, 'B cannot rename A object into their prefix');

reset role;

select is(
  (
    select count(*)
    from storage.objects
    where bucket_id = 'recipe-images'
      and name = 'users/11111111-1111-4111-8111-111111111111/note.jpg'
  ),
  1::bigint,
  'A object name survived B'
);

-- The anon key is in the phone binary. These tables grant nothing to anon.
-- extraction_jobs writes are service-role only and are not asserted in this file.

reset role;
set local role anon;

select throws_ok(
  $$ select * from public.recipes $$,
  '42501',
  NULL,
  'anon cannot read recipes'
);

select throws_ok(
  $$ select * from public.categories $$,
  '42501',
  NULL,
  'anon cannot read categories'
);

select throws_ok(
  $$ select * from public.extraction_jobs $$,
  '42501',
  NULL,
  'anon cannot read extraction jobs'
);

select * from finish();
rollback;
