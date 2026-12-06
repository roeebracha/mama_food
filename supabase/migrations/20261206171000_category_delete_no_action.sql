-- A direct delete of a category that still labels a recipe must fail.
-- RESTRICT fires as soon as the category row is deleted, which aborts account
-- deletion while recipe_categories still exist. Plain NO ACTION did the same
-- on this Postgres. DEFERRABLE INITIALLY IMMEDIATE waits until the end of the
-- statement: the recipe cascade removes the join rows first, then the check
-- runs. A direct category delete still fails, because nothing removed the links.

alter table public.recipe_categories
  drop constraint recipe_categories_category_id_fkey;

alter table public.recipe_categories
  add constraint recipe_categories_category_id_fkey
  foreign key (category_id) references public.categories (id)
  on delete no action
  deferrable initially immediate;
