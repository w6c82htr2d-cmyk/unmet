-- Lets a signed-in person delete their own account from the app (Apple requires it for apps with
-- accounts). Deleting the auth.users row removes all of their rows through "on delete cascade".
-- NOT YET APPLIED to any Supabase project: accounts are switched off in the first app beta.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = me;
end $$;

revoke all on function public.delete_my_account() from public, anon, service_role;
grant execute on function public.delete_my_account() to authenticated;
