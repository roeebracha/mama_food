-- A direct delete of a category that still labels a recipe must fail.
-- ON DELETE NO ACTION is checked at the end of the statement, unlike RESTRICT
-- which is checked immediately. Deleting an auth user cascades profiles, then
-- categories and recipes. The recipe cascade removes recipe_categories before
-- the NO ACTION check, so account deletion still succeeds.

alter table public.recipe_categories
  drop constraint recipe_categories_category_id_fkey;

alter table public.recipe_categories
  add constraint recipe_categories_category_id_fkey
  foreign key (category_id) references public.categories (id) on delete no action;
