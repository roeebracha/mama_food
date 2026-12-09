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

-- An extraction job reads one photo or one page, never both and never neither.
set local role service_role;

select lives_ok(
  $$ insert into public.extraction_jobs (user_id, status, source_type, source_url)
     values (
       '11111111-1111-4111-8111-111111111111',
       'queued',
       'link',
       'https://example.com/recipe'
     ) $$,
  'a link job is stored with a page and no path'
);

select throws_ok(
  $$ insert into public.extraction_jobs (user_id, status, source_type, source_path, source_url)
     values (
       '11111111-1111-4111-8111-111111111111',
       'queued',
       'link',
       'users/11111111-1111-4111-8111-111111111111/note.jpg',
       'https://example.com/recipe'
     ) $$,
  '23514',
  null,
  'a link job cannot also carry a photo'
);

select throws_ok(
  $$ insert into public.extraction_jobs (user_id, status, source_type)
     values ('11111111-1111-4111-8111-111111111111', 'queued', 'link') $$,
  '23514',
  null,
  'a link job without a page is rejected'
);

select throws_ok(
  $$ insert into public.extraction_jobs (user_id, status, source_type, source_path, source_url)
     values (
       '11111111-1111-4111-8111-111111111111',
       'queued',
       'photo',
       'users/11111111-1111-4111-8111-111111111111/note.jpg',
       'https://example.com/recipe'
     ) $$,
  '23514',
  null,
  'only a link job carries a page'
);

select throws_ok(
  $$ insert into public.extraction_jobs (user_id, status, source_type)
     values ('11111111-1111-4111-8111-111111111111', 'queued', 'photo') $$,
  '23514',
  null,
  'a photo job still needs a path'
);

select throws_ok(
  $$ insert into public.extraction_jobs (user_id, status, source_type, source_url)
     values (
       '11111111-1111-4111-8111-111111111111',
       'queued',
       'link',
       'file:///etc/passwd'
     ) $$,
  '23514',
  null,
  'a job page is an http or https address'
);

select throws_ok(
  format(
    $$ insert into public.extraction_jobs (user_id, status, source_type, source_url)
       values (
         '11111111-1111-4111-8111-111111111111',
         'queued',
         'link',
         %L
       ) $$,
    'https://example.com/' || repeat('a', 2048)
  ),
  '23514',
  null,
  'a job page is at most 2048 characters'
);

select throws_ok(
  $$ insert into public.extraction_jobs (user_id, status, source_type, source_url)
     values (
       '11111111-1111-4111-8111-111111111111',
       'queued',
       'url',
       'https://example.com/recipe'
     ) $$,
  '23514',
  null,
  'the job source type stays in the four we read'
);

reset role;

-- A recipe keeps the page it was imported from, and only then.
select lives_ok(
  $$ insert into public.recipes (id, user_id, title, source_type, source_url)
     values (
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       '11111111-1111-4111-8111-111111111111',
       'שקשוקה מהאתר',
       'link',
       'https://example.com/recipe'
     ) $$,
  'a link recipe keeps its page'
);

select throws_ok(
  $$ insert into public.recipes (id, user_id, title, source_type, source_url)
     values (
       'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
       '11111111-1111-4111-8111-111111111111',
       'שקשוקה מהפתק',
       'handwritten',
       'https://example.com/recipe'
     ) $$,
  '23514',
  null,
  'only a link recipe has a page'
);

select throws_ok(
  $$ insert into public.recipes (id, user_id, title, source_type, source_url)
     values (
       'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
       '11111111-1111-4111-8111-111111111111',
       'שקשוקה',
       'link',
       'javascript:alert(1)'
     ) $$,
  '23514',
  null,
  'a recipe page is an http or https address'
);

-- save_recipe carries the page through, and drops it for any other source.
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
      'id', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      'title', 'עוגת שוקולד',
      'servings', 8,
      'prepTimeMinutes', 15,
      'cookTimeMinutes', 40,
      'sourceType', 'link',
      'sourceUrl', 'https://example.com/cake',
      'notes', null,
      'tags', jsonb_build_array('קינוח'),
      'createdAt', '2026-12-08T08:00:00.000Z',
      'updatedAt', '2026-12-08T08:00:00.000Z',
      'categoryIds', jsonb_build_array(),
      'ingredients', jsonb_build_array(
        jsonb_build_object(
          'id', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          'quantity', 200,
          'unit', 'גרם',
          'name', 'שוקולד',
          'note', null
        )
      ),
      'steps', jsonb_build_array(
        jsonb_build_object(
          'id', 'ffffffff-ffff-4fff-8fff-ffffffffffff',
          'order', 1,
          'text', 'להמיס את השוקולד.'
        )
      ),
      'originalImages', jsonb_build_array()
    )
  ),
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
  'save_recipe stores a recipe imported from a page'
);

select is(
  (
    select source_url
    from public.recipes
    where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  ),
  'https://example.com/cake',
  'the page is saved with the recipe'
);

-- Re-saving the recipe without a page clears it. The save and the read are
-- separate statements, because a statement sees the row as it was when it began.
select is(
  public.save_recipe(
    jsonb_build_object(
      'id', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      'title', 'עוגת שוקולד',
      'servings', 8,
      'prepTimeMinutes', 15,
      'cookTimeMinutes', 40,
      'sourceType', 'manual',
      'sourceUrl', null,
      'notes', null,
      'tags', jsonb_build_array('קינוח'),
      'createdAt', '2026-12-08T08:00:00.000Z',
      'updatedAt', '2026-12-08T09:00:00.000Z',
      'categoryIds', jsonb_build_array(),
      'ingredients', jsonb_build_array(
        jsonb_build_object(
          'id', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          'quantity', 200,
          'unit', 'גרם',
          'name', 'שוקולד',
          'note', null
        )
      ),
      'steps', jsonb_build_array(
        jsonb_build_object(
          'id', 'ffffffff-ffff-4fff-8fff-ffffffffffff',
          'order', 1,
          'text', 'להמיס את השוקולד.'
        )
      ),
      'originalImages', jsonb_build_array()
    )
  ),
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
  'the same recipe saves again as a manual recipe'
);

select is(
  (
    select source_url
    from public.recipes
    where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  ),
  null,
  'a recipe the cook detached from its page keeps no URL'
);

select * from finish();
rollback;
