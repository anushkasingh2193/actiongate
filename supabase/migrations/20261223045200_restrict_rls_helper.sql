-- Supabase's automatic RLS helper is administrative only and must not be
-- callable through the exposed API roles.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
