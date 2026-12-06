-- A category that still labels a recipe cannot disappear out from under that recipe.
-- Deleting the recipe still removes the join row (recipe_id stays ON DELETE CASCADE).

alter table public.recipe_categories
  drop constraint recipe_categories_category_id_fkey;

alter table public.recipe_categories
  add constraint recipe_categories_category_id_fkey
  foreign key (category_id) references public.categories (id) on delete restrict;
