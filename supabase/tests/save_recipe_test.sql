begin;

select no_plan();

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  (
    '00000000-0000-0000-0000-000000000000',
    '11111111-1111-4111-8111-111111111111',
    'authenticated', 'authenticated', 'a@example.com', '', now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '22222222-2222-4222-8222-222222222222',
    'authenticated', 'authenticated', 'b@example.com', '', now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
    now(), now(), '', '', '', ''
  );

insert into public.categories (id, user_id, name, sort_order)
values (
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  '11111111-1111-4111-8111-111111111111',
  'שבת',
  0
);

insert into public.recipes (id, user_id, title, source_type)
values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '11111111-1111-4111-8111-111111111111',
  'לפני',
  'manual'
);

insert into public.ingredients (id, recipe_id, position, quantity, name)
values (
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  1,
  1,
  'שעועית'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
set local role authenticated;

select is(
  public.save_recipe(
    jsonb_build_object(
      'id', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'title', 'שקשוקה',
      'servings', 2,
      'prepTimeMinutes', 10,
      'cookTimeMinutes', null,
      'sourceType', 'manual',
      'notes', null,
      'tags', jsonb_build_array('בוקר'),
      'createdAt', '2026-12-06T08:00:00.000Z',
      'updatedAt', '2026-12-06T08:00:00.000Z',
      'categoryIds', jsonb_build_array('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
      'ingredients', jsonb_build_array(jsonb_build_object(
        'id', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        'quantity', 2,
        'unit', null,
        'name', 'ביצים',
        'note', null
      )),
      'steps', jsonb_build_array(jsonb_build_object(
        'id', 'ffffffff-ffff-4fff-8fff-ffffffffffff',
        'order', 1,
        'text', 'לטגן.'
      )),
      'originalImages', jsonb_build_array(jsonb_build_object(
        'id', '99999999-9999-4999-8999-999999999999',
        'path', 'users/11111111-1111-4111-8111-111111111111/note.jpg'
      ))
    )
  ),
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid,
  'save_recipe returns the saved id'
);

select is(
  (select title from public.recipes where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  'שקשוקה',
  'the recipe row was written'
);
select is(
  (select count(*) from public.ingredients where recipe_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  1::bigint,
  'ingredients were written'
);
select is(
  (select count(*) from public.recipe_categories where recipe_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  1::bigint,
  'the category link was written'
);

select throws_ok(
  $$
    select public.save_recipe(
      jsonb_build_object(
        'id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'title', 'אחרי',
        'servings', null,
        'prepTimeMinutes', null,
        'cookTimeMinutes', null,
        'sourceType', 'manual',
        'notes', null,
        'tags', '[]'::jsonb,
        'createdAt', '2026-12-06T08:00:00.000Z',
        'updatedAt', '2026-12-06T09:00:00.000Z',
        'categoryIds', '[]'::jsonb,
        'ingredients', jsonb_build_array(jsonb_build_object(
          'id', '12121212-1212-4121-8121-121212121212',
          'quantity', -1,
          'unit', null,
          'name', 'רע',
          'note', null
        )),
        'steps', '[]'::jsonb,
        'originalImages', '[]'::jsonb
      )
    )
  $$,
  '23514',
  null,
  'a negative quantity raises'
);

select is(
  (select title from public.recipes where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'לפני',
  'a failed save leaves the recipe title unchanged'
);
select is(
  (select name from public.ingredients where recipe_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'שעועית',
  'a failed save leaves the old ingredient'
);

select throws_ok(
  $$
    select public.save_recipe(
      jsonb_build_object(
        'id', 'abababab-abab-4aba-8aba-abababababab',
        'title', 'זרה',
        'servings', null,
        'prepTimeMinutes', null,
        'cookTimeMinutes', null,
        'sourceType', 'manual',
        'notes', null,
        'tags', '[]'::jsonb,
        'createdAt', '2026-12-06T08:00:00.000Z',
        'updatedAt', '2026-12-06T08:00:00.000Z',
        'categoryIds', jsonb_build_array('cdcdcdcd-cdcd-4cdc-8cdc-cdcdcdcdcdcd'),
        'ingredients', '[]'::jsonb,
        'steps', '[]'::jsonb,
        'originalImages', '[]'::jsonb
      )
    )
  $$,
  'UCATG',
  null,
  'an unknown category raises UCATG'
);

reset role;
select set_config(
  'request.jwt.claims',
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
set local role authenticated;

select throws_ok(
  $$
    select public.save_recipe(
      jsonb_build_object(
        'id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'title', 'גנוב',
        'servings', null,
        'prepTimeMinutes', null,
        'cookTimeMinutes', null,
        'sourceType', 'manual',
        'notes', null,
        'tags', '[]'::jsonb,
        'createdAt', '2026-12-06T08:00:00.000Z',
        'updatedAt', '2026-12-06T08:00:00.000Z',
        'categoryIds', '[]'::jsonb,
        'ingredients', '[]'::jsonb,
        'steps', '[]'::jsonb,
        'originalImages', '[]'::jsonb
      )
    )
  $$,
  '42501',
  null,
  'B cannot save into A recipe'
);

reset role;

select is(
  (select title from public.recipes where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'לפני',
  'B left A recipe unchanged'
);

select finish();

rollback;
