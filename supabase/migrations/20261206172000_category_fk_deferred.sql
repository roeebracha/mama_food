-- Plain ON DELETE NO ACTION still fires while categories are deleted, before the
-- recipe cascade removes recipe_categories, so deleting an auth user fails.
-- A deferrable immediate check waits until the statement ends. A direct delete
-- of a category that is still referenced still fails with 23503.

alter table public.recipe_categories
  drop constraint recipe_categories_category_id_fkey;

alter table public.recipe_categories
  add constraint recipe_categories_category_id_fkey
  foreign key (category_id) references public.categories (id)
  on delete no action
  deferrable initially immediate;
