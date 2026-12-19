-- Access rules call auth.uid() / auth.jwt() once per query, not once per row (wrapped in a sub-select).
-- Every other access-rule test in this folder runs after the rewrite, so their passing shows the meaning is unchanged.

select tests.check(public.rls_wrap_auth_calls('(owner_id = auth.uid())') = '(owner_id = (select auth.uid()))', 'a bare call is wrapped');
select tests.check(public.rls_wrap_auth_calls('(owner_id = ( SELECT auth.uid() AS uid))') = '(owner_id = ( SELECT auth.uid() AS uid))', 'a wrapped call is left alone');
select tests.check(public.rls_wrap_auth_calls(null) is null, 'no expression stays empty');

select coalesce(string_agg(tablename || '.' || policyname, ', '), '') as bare from pg_policies
where schemaname = 'public'
  and (public.rls_wrap_auth_calls(qual) is distinct from qual or public.rls_wrap_auth_calls(with_check) is distinct from with_check) \gset
select tests.check(:'bare' = '', 'no access rule calls auth.uid()/auth.jwt() per row; write (select auth.uid()) in new policies. Found: ' || :'bare');
