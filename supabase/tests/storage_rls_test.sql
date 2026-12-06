begin;

select no_plan();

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

select is(
  (
    with deleted as (
      delete from storage.objects
      where name = 'users/11111111-1111-4111-8111-111111111111/note.jpg'
      returning 1
    )
    select count(*) from deleted
  ),
  0::bigint,
  'B deletes nothing of A'
);

select finish();

rollback;
