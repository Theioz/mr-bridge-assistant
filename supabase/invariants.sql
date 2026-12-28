-- Rules every schema change must keep (#796). Read-only: it raises an error listing each breach.
--
-- web/smoke/stack.sh runs it after applying every migration to an empty database, so a pull request
-- that breaks a rule fails the Smoke check. It is also safe against the live database:
--
--   docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/invariants.sql
--
-- Objects that belong to an extension are skipped: this repo does not define them.

do $$
declare
  breaches text;
begin
  with
  rel as (
    select c.oid, c.relname, c.relkind, c.relrowsecurity, c.reloptions
      from pg_class c
     where c.relnamespace = 'public'::regnamespace
       and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
       and not exists (select 1 from pg_depend d
                        where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
  ),
  fn as (
    select p.oid, p.oid::regprocedure::text as signature, p.proconfig
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and not exists (select 1 from pg_depend d
                        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  ),
  breach(message) as (
    select format('table %s: row-level security is off', relname)
      from rel where relkind in ('r', 'p') and not relrowsecurity
    union all
    select format('%s: anon can %s', relname, privilege)
      from rel, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) privilege
     where relkind <> 'S' and has_table_privilege('anon', oid, privilege)
    union all
    select format('sequence %s: anon can %s', relname, privilege)
      from rel, unnest(array['USAGE', 'SELECT', 'UPDATE']) privilege
     where relkind = 'S' and has_sequence_privilege('anon', oid, privilege)
    union all
    select format('view %s: not security_invoker, so it bypasses row-level security', relname)
      from rel
     where relkind = 'v'
       and not coalesce(reloptions && array['security_invoker=true', 'security_invoker=on'], false)
    union all
    select format('function %s: anon can execute it', signature)
      from fn where has_function_privilege('anon', oid, 'EXECUTE')
    union all
    select format('function %s: search_path is not pinned', signature)
      from fn
     where not exists (select 1 from unnest(proconfig) setting where setting like 'search_path=%')
  )
  select string_agg('  ' || message, E'\n' order by message) into breaches from breach;

  if breaches is not null then
    raise exception E'schema invariants broken:\n%', breaches;
  end if;
end
$$;
