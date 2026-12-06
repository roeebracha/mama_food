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

select is(
  (select count(*) from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  1::bigint,
  'signing up creates a profile row'
);

select is(
  (
    select count(*)
    from public.categories
    where user_id in (
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222'
    )
  ),
  0::bigint,
  'signup does not seed categories'
);

-- Constraint mirror of the zod contract, checked before role switch.
select throws_ok(
  $$ insert into public.recipes (user_id, title, source_type, servings)
     values ('11111111-1111-4111-8111-111111111111', 'bad', 'manual', 0) $$,
  '23514',
  NULL,
  'servings must be null or positive'
);

insert into public.recipes (id, user_id, title, source_type)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'חמין', 'handwritten');

select throws_ok(
  $$ insert into public.ingredients (recipe_id, position, quantity, name)
     values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, -1, 'מלח') $$,
  '23514',
  NULL,
  'quantity cannot be negative'
);

select throws_ok(
  $$ insert into public.recipe_images (recipe_id, path)
     values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'https://example.com/a.jpg') $$,
  '23514',
  NULL,
  'image path cannot be an https URL'
);

select throws_ok(
  $$ insert into public.extraction_jobs (user_id, status, source_type, source_path)
     values (
       '11111111-1111-4111-8111-111111111111',
       'done',
       'handwritten',
       'users/a/note.jpg'
     ) $$,
  '23514',
  NULL,
  'a done job requires a result'
);

-- Own-row fixture written as the table owner, then read as each user.
insert into public.categories (id, user_id, name, sort_order)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111', 'של סבתא', 0);

insert into public.ingredients (recipe_id, position, quantity, unit, name)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 500, 'גרם', 'שעועית');

insert into public.steps (recipe_id, "order", text)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 'מבשלים לילה שלם.');

insert into public.recipe_categories (recipe_id, category_id)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

insert into public.recipe_images (recipe_id, path)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'users/a/recipes/hamin.jpg');

insert into public.extraction_jobs (id, user_id, status, source_type, source_path)
values (
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  '11111111-1111-4111-8111-111111111111',
  'queued',
  'handwritten',
  'users/a/recipes/hamin.jpg'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
set local role authenticated;

select is((select count(*) from public.recipes), 1::bigint, 'A reads their recipe');
select is((select count(*) from public.categories), 1::bigint, 'A reads their category');
select is((select count(*) from public.ingredients), 1::bigint, 'A reads their ingredient');
select is((select count(*) from public.steps), 1::bigint, 'A reads their step');
select is((select count(*) from public.recipe_categories), 1::bigint, 'A reads their recipe category');
select is((select count(*) from public.recipe_images), 1::bigint, 'A reads their image path');
select is((select count(*) from public.extraction_jobs), 1::bigint, 'A reads their extraction job');
select is((select count(*) from public.profiles), 1::bigint, 'A reads only their profile');

select throws_ok(
  $$ insert into public.extraction_jobs (user_id, status, source_type, source_path)
     values (
       '11111111-1111-4111-8111-111111111111',
       'queued',
       'photo',
       'users/a/another.jpg'
     ) $$,
  '42501',
  NULL,
  'A cannot insert an extraction job'
);

select throws_ok(
  $$ update public.extraction_jobs
     set status = 'failed', error = 'no'
     where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' $$,
  '42501',
  NULL,
  'A cannot update an extraction job'
);

select throws_ok(
  $$ delete from public.extraction_jobs
     where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' $$,
  '42501',
  NULL,
  'A cannot delete an extraction job'
);

reset role;
select set_config(
  'request.jwt.claims',
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
set local role authenticated;

select is((select count(*) from public.recipes), 0::bigint, 'B cannot read A recipes');
select is((select count(*) from public.categories), 0::bigint, 'B cannot read A categories');
select is((select count(*) from public.ingredients), 0::bigint, 'B cannot read A ingredients');
select is((select count(*) from public.steps), 0::bigint, 'B cannot read A steps');
select is((select count(*) from public.recipe_categories), 0::bigint, 'B cannot read A recipe categories');
select is((select count(*) from public.recipe_images), 0::bigint, 'B cannot read A image paths');
select is((select count(*) from public.extraction_jobs), 0::bigint, 'B cannot read A extraction jobs');
select is(
  (select count(*) from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'B cannot read A profile'
);

with updated as (
  update public.recipes set title = 'גנוב' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' returning 1
)
select is((select count(*) from updated), 0::bigint, 'B cannot update A recipe');

with deleted as (
  delete from public.categories where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' returning 1
)
select is((select count(*) from deleted), 0::bigint, 'B cannot delete A category');

select throws_ok(
  $$ insert into public.recipes (user_id, title, source_type)
     values ('11111111-1111-4111-8111-111111111111', 'גנוב', 'manual') $$,
  '42501',
  NULL,
  'B cannot insert a recipe as A'
);

select throws_ok(
  $$ insert into public.ingredients (recipe_id, position, name)
     values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 2, 'גנוב') $$,
  '42501',
  NULL,
  'B cannot insert an ingredient on A recipe'
);

select throws_ok(
  $$ insert into public.steps (recipe_id, "order", text)
     values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 2, 'גנוב') $$,
  '42501',
  NULL,
  'B cannot insert a step on A recipe'
);

select throws_ok(
  $$ insert into public.recipe_images (recipe_id, path)
     values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'users/b/stolen.jpg') $$,
  '42501',
  NULL,
  'B cannot insert an image on A recipe'
);

select throws_ok(
  $$ insert into public.recipe_categories (recipe_id, category_id)
     values (
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
     ) $$,
  '42501',
  NULL,
  'B cannot attach A category'
);

with updated as (
  update public.profiles set display_name = 'גנוב'
  where id = '11111111-1111-4111-8111-111111111111'
  returning 1
)
select is((select count(*) from updated), 0::bigint, 'B cannot update A profile');

select throws_ok(
  $$ insert into public.extraction_jobs (user_id, status, source_type, source_path)
     values (
       '11111111-1111-4111-8111-111111111111',
       'queued',
       'photo',
       'users/b/stolen.jpg'
     ) $$,
  '42501',
  NULL,
  'B cannot insert an extraction job as A'
);

select * from finish();
rollback;
