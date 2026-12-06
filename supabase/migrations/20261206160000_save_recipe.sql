-- One transaction for a recipe and its children. PostgREST cannot wrap several
-- requests in a transaction, so the API calls this function. security invoker
-- keeps RLS in force. user_id always comes from auth.uid(), never the payload.

create or replace function public.save_recipe(p_recipe jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  rid uuid := (p_recipe->>'id')::uuid;
  category_id uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if rid is null then
    raise exception 'recipe id is required' using errcode = '22023';
  end if;

  for category_id in
    select value::uuid
    from pg_catalog.jsonb_array_elements_text(coalesce(p_recipe->'categoryIds', '[]'::jsonb)) as value
  loop
    if not exists (
      select 1
      from public.categories
      where id = category_id
        and user_id = uid
    ) then
      raise exception 'unknown-category' using errcode = 'UCATG';
    end if;
  end loop;

  insert into public.recipes (
    id,
    user_id,
    title,
    servings,
    prep_time_minutes,
    cook_time_minutes,
    source_type,
    notes,
    tags,
    created_at,
    updated_at
  ) values (
    rid,
    uid,
    p_recipe->>'title',
    (p_recipe->>'servings')::integer,
    (p_recipe->>'prepTimeMinutes')::integer,
    (p_recipe->>'cookTimeMinutes')::integer,
    p_recipe->>'sourceType',
    p_recipe->>'notes',
    coalesce(
      (
        select pg_catalog.array_agg(tag order by ord)
        from pg_catalog.jsonb_array_elements_text(coalesce(p_recipe->'tags', '[]'::jsonb))
          with ordinality as item(tag, ord)
      ),
      '{}'::text[]
    ),
    (p_recipe->>'createdAt')::timestamptz,
    (p_recipe->>'updatedAt')::timestamptz
  )
  on conflict (id) do update set
    title = excluded.title,
    servings = excluded.servings,
    prep_time_minutes = excluded.prep_time_minutes,
    cook_time_minutes = excluded.cook_time_minutes,
    source_type = excluded.source_type,
    notes = excluded.notes,
    tags = excluded.tags,
    updated_at = excluded.updated_at
  where public.recipes.user_id = (select auth.uid());

  if not exists (
    select 1 from public.recipes where id = rid and user_id = uid
  ) then
    raise exception 'not owner' using errcode = '42501';
  end if;

  delete from public.ingredients where recipe_id = rid;
  delete from public.steps where recipe_id = rid;
  delete from public.recipe_categories where recipe_id = rid;
  delete from public.recipe_images where recipe_id = rid;

  insert into public.ingredients (id, recipe_id, position, quantity, unit, name, note)
  select
    (item.value->>'id')::uuid,
    rid,
    item.ord::integer,
    (item.value->>'quantity')::numeric,
    item.value->>'unit',
    item.value->>'name',
    item.value->>'note'
  from pg_catalog.jsonb_array_elements(coalesce(p_recipe->'ingredients', '[]'::jsonb))
    with ordinality as item(value, ord);

  insert into public.steps (id, recipe_id, "order", text)
  select
    (value->>'id')::uuid,
    rid,
    (value->>'order')::integer,
    value->>'text'
  from pg_catalog.jsonb_array_elements(coalesce(p_recipe->'steps', '[]'::jsonb)) as value;

  insert into public.recipe_categories (recipe_id, category_id)
  select rid, value::uuid
  from pg_catalog.jsonb_array_elements_text(coalesce(p_recipe->'categoryIds', '[]'::jsonb)) as value;

  insert into public.recipe_images (id, recipe_id, path)
  select (value->>'id')::uuid, rid, value->>'path'
  from pg_catalog.jsonb_array_elements(coalesce(p_recipe->'originalImages', '[]'::jsonb)) as value;

  return rid;
end;
$$;

revoke all on function public.save_recipe(jsonb) from public;
revoke all on function public.save_recipe(jsonb) from anon;
grant execute on function public.save_recipe(jsonb) to authenticated;
