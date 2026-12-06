-- ON DELETE NO ACTION on recipe_categories.category_id is checked as soon as
-- the category row is deleted. Deleting auth.users cascades to the profile,
-- and Postgres then deletes categories and recipes in an order that still
-- sees the join rows. DEFERRABLE INITIALLY IMMEDIATE did not move that check
-- to the end of the outer statement.
--
-- Clear this user's join rows before the profile row goes. The category
-- cascade then finds nothing to block it, and the recipe cascade removes the
-- rest. A direct delete of a category does not fire this trigger, so a
-- category that still labels a recipe still fails with 23503.

create or replace function public.clear_recipe_categories_before_profile_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.recipe_categories
  where recipe_id in (
    select recipes.id
    from public.recipes
    where recipes.user_id = old.id
  );

  return old;
end;
$$;

revoke all on function public.clear_recipe_categories_before_profile_delete() from public;
revoke all on function public.clear_recipe_categories_before_profile_delete() from anon, authenticated;
grant execute on function public.clear_recipe_categories_before_profile_delete() to supabase_auth_admin;

create trigger clear_recipe_categories_before_profile_delete
  before delete on public.profiles
  for each row
  execute function public.clear_recipe_categories_before_profile_delete();
