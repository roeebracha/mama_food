-- Mama data layer. Applied only after this migration is merged.
-- Do not push this file to the hosted project from CI.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public;
grant execute on function public.set_updated_at() to authenticated, service_role;

-- Profile row is integrity, not product logic: every auth user has exactly one
-- profile. Category seeding stays in apps/api (ADR-010).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;
grant execute on function public.handle_new_user() to supabase_auth_admin;

-- Copy the provider subject from the identity row. Do not read user_metadata.
create or replace function public.sync_profile_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.identity_data->>'sub' is null then
    return new;
  end if;

  update public.profiles
  set
    provider = new.provider,
    provider_subject = new.identity_data->>'sub'
  where id = new.user_id;

  return new;
end;
$$;

revoke all on function public.sync_profile_identity() from public;
grant execute on function public.sync_profile_identity() to supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  provider text,
  provider_subject text,
  display_name text,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint profiles_subject_pair check (
    (provider is null and provider_subject is null)
    or (provider is not null and provider_subject is not null and length(provider_subject) > 0)
  ),
  constraint profiles_provider_subject_unique unique (provider, provider_subject)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint categories_name_per_user unique (user_id, name)
);

-- A CHECK constraint cannot contain a subquery. The same rules live in this function.
create function public.tags_are_clean(tags text[])
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select
    not exists (
      select 1 from unnest(tags) as tag
      where tag is null or btrim(tag) = ''
    )
    and cardinality(tags) = (select count(distinct tag) from unnest(tags) as tag);
$$;

revoke all on function public.tags_are_clean(text[]) from public;
grant execute on function public.tags_are_clean(text[]) to authenticated, service_role;

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  servings integer check (servings is null or servings > 0),
  prep_time_minutes integer check (prep_time_minutes is null or prep_time_minutes >= 0),
  cook_time_minutes integer check (cook_time_minutes is null or cook_time_minutes >= 0),
  source_type text not null check (
    source_type in ('handwritten', 'screenshot', 'photo', 'manual', 'link')
  ),
  notes text check (notes is null or length(btrim(notes)) > 0),
  tags text[] not null default '{}',
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint recipes_updated_after_created check (updated_at >= created_at),
  constraint recipes_tags_clean check (public.tags_are_clean(tags))
);

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  position integer not null check (position > 0),
  quantity numeric check (quantity is null or quantity >= 0),
  unit text check (unit is null or length(btrim(unit)) > 0),
  name text not null check (length(btrim(name)) > 0),
  note text check (note is null or length(btrim(note)) > 0),
  constraint ingredients_position_per_recipe unique (recipe_id, position)
);

create table public.steps (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  "order" integer not null check ("order" > 0),
  text text not null check (length(btrim(text)) > 0),
  constraint steps_order_per_recipe unique (recipe_id, "order")
);

create table public.recipe_categories (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  primary key (recipe_id, category_id)
);

create table public.recipe_images (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  path text not null,
  created_at timestamptz not null default pg_catalog.now(),
  constraint recipe_images_path_is_storage_path check (
    path !~* '^https?://'
    and path !~* '^(file|blob|data):'
    and left(path, 1) <> '/'
    and length(btrim(path)) > 0
  )
);

create type public.extraction_status as enum ('queued', 'processing', 'done', 'failed');

create table public.extraction_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.extraction_status not null default 'queued',
  source_type text not null check (source_type in ('handwritten', 'screenshot', 'photo')),
  source_path text not null,
  result jsonb,
  error text,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint extraction_jobs_path_is_storage_path check (
    source_path !~* '^https?://'
    and source_path !~* '^(file|blob|data):'
    and left(source_path, 1) <> '/'
    and length(btrim(source_path)) > 0
  ),
  constraint extraction_jobs_updated_after_created check (updated_at >= created_at),
  constraint extraction_jobs_done_has_result check (status <> 'done' or result is not null),
  constraint extraction_jobs_result_only_when_done check (status = 'done' or result is null),
  constraint extraction_jobs_failed_has_error check (
    status <> 'failed' or (error is not null and length(btrim(error)) > 0)
  ),
  constraint extraction_jobs_error_only_when_failed check (status = 'failed' or error is null)
);

-- No category seed. ADR-010: apps/api inserts the default shelves at signup.

-- ---------------------------------------------------------------------------
-- Indexes used by RLS and foreign keys
-- ---------------------------------------------------------------------------

create index categories_user_id_idx on public.categories (user_id);
create index recipes_user_id_idx on public.recipes (user_id);
create index ingredients_recipe_id_idx on public.ingredients (recipe_id);
create index steps_recipe_id_idx on public.steps (recipe_id);
create index recipe_categories_category_id_idx on public.recipe_categories (category_id);
create index recipe_images_recipe_id_idx on public.recipe_images (recipe_id);
create index extraction_jobs_user_id_idx on public.extraction_jobs (user_id);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create trigger recipes_set_updated_at
  before update on public.recipes
  for each row execute function public.set_updated_at();

create trigger extraction_jobs_set_updated_at
  before update on public.extraction_jobs
  for each row execute function public.set_updated_at();

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger on_auth_identity_created
  after insert on auth.identities
  for each row execute function public.sync_profile_identity();

-- ---------------------------------------------------------------------------
-- RLS. Own rows only. Child rows follow the parent recipe (and category).
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.recipes enable row level security;
alter table public.ingredients enable row level security;
alter table public.steps enable row level security;
alter table public.recipe_categories enable row level security;
alter table public.recipe_images enable row level security;
alter table public.extraction_jobs enable row level security;

alter table public.profiles force row level security;
alter table public.categories force row level security;
alter table public.recipes force row level security;
alter table public.ingredients force row level security;
alter table public.steps force row level security;
alter table public.recipe_categories force row level security;
alter table public.recipe_images force row level security;
alter table public.extraction_jobs force row level security;

create policy profiles_own on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy categories_own on public.categories
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy recipes_own on public.recipes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy ingredients_own on public.ingredients
  for all to authenticated
  using (
    exists (
      select 1 from public.recipes as r
      where r.id = recipe_id and r.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.recipes as r
      where r.id = recipe_id and r.user_id = (select auth.uid())
    )
  );

create policy steps_own on public.steps
  for all to authenticated
  using (
    exists (
      select 1 from public.recipes as r
      where r.id = recipe_id and r.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.recipes as r
      where r.id = recipe_id and r.user_id = (select auth.uid())
    )
  );

create policy recipe_categories_own on public.recipe_categories
  for all to authenticated
  using (
    exists (
      select 1 from public.recipes as r
      where r.id = recipe_id and r.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.categories as c
      where c.id = category_id and c.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.recipes as r
      where r.id = recipe_id and r.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.categories as c
      where c.id = category_id and c.user_id = (select auth.uid())
    )
  );

create policy recipe_images_own on public.recipe_images
  for all to authenticated
  using (
    exists (
      select 1 from public.recipes as r
      where r.id = recipe_id and r.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.recipes as r
      where r.id = recipe_id and r.user_id = (select auth.uid())
    )
  );

create policy extraction_jobs_own on public.extraction_jobs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on
  public.profiles,
  public.categories,
  public.recipes,
  public.ingredients,
  public.steps,
  public.recipe_categories,
  public.recipe_images,
  public.extraction_jobs
to authenticated;

revoke all on
  public.profiles,
  public.categories,
  public.recipes,
  public.ingredients,
  public.steps,
  public.recipe_categories,
  public.recipe_images,
  public.extraction_jobs
from anon;
