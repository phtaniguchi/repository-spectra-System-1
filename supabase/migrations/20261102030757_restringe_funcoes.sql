revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.is_team() from public, anon;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_team() to authenticated;
grant execute on function public.is_admin() to authenticated;
revoke execute on function public.merge_doc(text,text,jsonb) from anon;
