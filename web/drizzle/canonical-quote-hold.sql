-- Forward-only grant restriction for review. No direct persistent execution.
-- A future protected runner must validate the baseline, lock, ledger, receipt
-- and restore proof. No changes to history, saved builds or review privileges.
DO $guard$
BEGIN
  IF current_setting('server_version_num')::int / 10000 <> 16 OR current_user <> session_user
     OR (current_database(),session_user::text) NOT IN
       (('azurapc_phase2a_test','test_owner'),('azurapc_dev','azurapc_app'))
     OR NOT EXISTS (SELECT FROM pg_locks WHERE pid=pg_backend_pid() AND granted
       AND locktype='advisory' AND classid=0 AND objid=3001001 AND objsubid=1 AND mode='ExclusiveLock')
     OR NOT EXISTS (SELECT FROM maintenance.catalog_migration
       WHERE version='package-a-demo-provenance-1'
         AND hash='9e32a029ae7f57dedab2b1ec65fb4de81ae8316cba1622146560745123e15756')
     OR EXISTS (SELECT FROM maintenance.catalog_migration WHERE version='canonical-quote-hold-1')
     OR NOT has_any_column_privilege('azurapc_runtime','workspace.quote_request','INSERT')
  THEN RAISE EXCEPTION 'Guarded quote-hold baseline required'; END IF;
END $guard$;
-- PostgreSQL removes the matching column grants as well as table-level INSERT.
REVOKE INSERT ON workspace.quote_request FROM azurapc_runtime;
DO $post$
BEGIN
  IF has_any_column_privilege('azurapc_runtime','workspace.quote_request','INSERT')
     OR NOT has_table_privilege('azurapc_runtime','workspace.quote_request','SELECT')
     OR NOT has_any_column_privilege('azurapc_runtime','workspace.saved_build','INSERT')
  THEN RAISE EXCEPTION 'Unexpected workspace grants after quote hold'; END IF;
END $post$;
