-- Trigger functions on auth.users and auth.identities are not API endpoints.
-- The initial schema revoked EXECUTE from PUBLIC, but Supabase's default
-- privileges still grant EXECUTE on new public functions to anon and
-- authenticated directly. That later migration pattern (see
-- 20261206172000_clear_recipe_categories_before_profile_delete.sql) revokes
-- those roles by name. Do the same here so neither role can call these
-- SECURITY DEFINER functions through the Data API.
--
-- Both functions return trigger, so PostgREST cannot call them anyway, and a
-- trigger checks EXECUTE when it is created, not when it fires. The triggers
-- on_auth_user_created and on_auth_identity_created keep working, and
-- supabase_auth_admin keeps its explicit EXECUTE grant.

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.sync_profile_identity() from public, anon, authenticated;
