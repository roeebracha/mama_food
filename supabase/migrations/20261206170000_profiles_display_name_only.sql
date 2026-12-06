-- Authenticated users may change display_name and nothing else on their profile.
-- Insert and the provider columns stay with the security-definer auth triggers.
-- Deleting a profile happens by deleting the auth user (service role), which cascades.

drop policy profiles_own on public.profiles;

create policy profiles_select on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy profiles_update on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

revoke insert, update, delete on table public.profiles from authenticated;

grant update (display_name) on table public.profiles to authenticated;
