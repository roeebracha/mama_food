begin;

select no_plan();

select is(
  (select file_size_limit from storage.buckets where id = 'recipe-images'),
  5242880::bigint,
  'recipe-images rejects objects larger than 5 MiB'
);

select is(
  (select allowed_mime_types from storage.buckets where id = 'recipe-images'),
  array['image/jpeg']::text[],
  'recipe-images accepts jpeg only'
);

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
  'A can store an object under their own prefix'
);

select throws_ok(
  $$
    insert into storage.objects (bucket_id, name)
    values (
      'recipe-images',
      'users/22222222-2222-4222-8222-222222222222/note.jpg'
    )
  $$,
  '42501',
  null,
  'A cannot store an object under B'
);

select is(
  (select count(*) from storage.objects where bucket_id = 'recipe-images'),
  1::bigint,
  'A sees their object'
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
  (select count(*) from storage.objects where bucket_id = 'recipe-images'),
  0::bigint,
  'B cannot see A object'
);

-- Storage rejects direct DELETE from SQL. The policy is what the Storage API enforces.
select is(
  (
    select count(*)
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'recipe_images_delete'
      and cmd = 'DELETE'
  ),
  1::bigint,
  'recipe images have a delete policy for the Storage API'
);

select finish();

rollback;
