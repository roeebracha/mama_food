-- Local development user and a few Hebrew recipes.
-- The plaintext password is documented in README.md only. This file stores a bcrypt hash.
-- Inserting auth.users and auth.identities runs the profile triggers.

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
  'd0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0',
  'authenticated',
  'authenticated',
  'dev@mama.local',
  '$2b$12$QvShV5k4nfWY.vMv03.0ru0fOi75XrdbCualgFION659ffF9cA8Bq',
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

insert into auth.identities (
  provider_id,
  user_id,
  identity_data,
  provider,
  last_sign_in_at,
  created_at,
  updated_at
) values (
  'dev@mama.local',
  'd0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0',
  '{"sub":"dev@mama.local","email":"dev@mama.local"}'::jsonb,
  'email',
  now(),
  now(),
  now()
);

update public.profiles
set display_name = 'משתמשת פיתוח'
where id = 'd0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0';

insert into public.categories (id, user_id, name, sort_order) values
  ('c1111111-1111-4111-8111-111111111111', 'd0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0', 'של סבתא', 0),
  ('c2222222-2222-4222-8222-222222222222', 'd0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0', 'מהיר ליום חול', 1),
  ('c3333333-3333-4333-8333-333333333333', 'd0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0', 'שבת וחג', 2);

insert into public.recipes (
  id, user_id, title, servings, prep_time_minutes, cook_time_minutes, source_type, notes, tags
) values
  (
    'a1111111-1111-4111-8111-111111111111',
    'd0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0',
    'שקשוקה',
    4,
    15,
    25,
    'manual',
    'לחם טרי בצד.',
    array['בוקר', 'מחבת']
  ),
  (
    'a2222222-2222-4222-8222-222222222222',
    'd0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0',
    'חמין של שישי',
    8,
    40,
    720,
    'manual',
    null,
    array['שבת']
  ),
  (
    'a3333333-3333-4333-8333-333333333333',
    'd0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0',
    'סלט ישראלי',
    4,
    15,
    null,
    'manual',
    null,
    array['קיץ']
  );

insert into public.ingredients (recipe_id, position, quantity, unit, name, note) values
  ('a1111111-1111-4111-8111-111111111111', 1, 6, null, 'עגבניות בשלות', null),
  ('a1111111-1111-4111-8111-111111111111', 2, 4, null, 'ביצים', null),
  ('a1111111-1111-4111-8111-111111111111', 3, null, null, 'מלח', 'לפי הטעם'),
  ('a2222222-2222-4222-8222-222222222222', 1, 500, 'גרם', 'שעועית לבנה', null),
  ('a2222222-2222-4222-8222-222222222222', 2, 6, null, 'תפוחי אדמה', null),
  ('a3333333-3333-4333-8333-333333333333', 1, 4, null, 'עגבניות', null),
  ('a3333333-3333-4333-8333-333333333333', 2, 2, null, 'מלפפונים', null),
  ('a3333333-3333-4333-8333-333333333333', 3, 1, null, 'לימון', null);

insert into public.steps (recipe_id, "order", text) values
  ('a1111111-1111-4111-8111-111111111111', 1, 'מטגנים בצל בשמן עד שהוא שקוף.'),
  ('a1111111-1111-4111-8111-111111111111', 2, 'מוסיפים עגבניות ומבשלים לרוטב, ואז ביצים.'),
  ('a2222222-2222-4222-8222-222222222222', 1, 'מסדרים שעועית, תפוחי אדמה וביצים בסיר.'),
  ('a2222222-2222-4222-8222-222222222222', 2, 'מכסים במים ומבשלים לילה על חום נמוך.'),
  ('a3333333-3333-4333-8333-333333333333', 1, 'קוצצים את הירקות, סוחטים לימון, ומתבלים במלח.');

insert into public.recipe_categories (recipe_id, category_id) values
  ('a1111111-1111-4111-8111-111111111111', 'c2222222-2222-4222-8222-222222222222'),
  ('a2222222-2222-4222-8222-222222222222', 'c1111111-1111-4111-8111-111111111111'),
  ('a2222222-2222-4222-8222-222222222222', 'c3333333-3333-4333-8333-333333333333'),
  ('a3333333-3333-4333-8333-333333333333', 'c2222222-2222-4222-8222-222222222222');
