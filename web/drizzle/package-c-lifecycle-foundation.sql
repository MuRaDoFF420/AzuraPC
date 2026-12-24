-- Forward-only review candidate. The protected runner owns BEGIN, the ledger,
-- backup proof, postflight and COMMIT. This stage cannot perform a lifecycle action.
DO $check$
BEGIN
  IF (current_database(), session_user::text) NOT IN
       (('azurapc_dev','azurapc_app'), ('azurapc_phase2a_test','test_owner'))
     OR current_user <> session_user
     OR current_setting('server_version_num')::int / 10000 <> 16
     OR NOT EXISTS (SELECT FROM pg_locks WHERE pid = pg_backend_pid()
         AND locktype = 'advisory' AND classid = 0 AND objid = 3001001 AND objsubid = 1
         AND mode = 'ExclusiveLock' AND granted)
     OR NOT EXISTS (SELECT FROM maintenance.catalog_migration
         WHERE version = 'package-a-demo-provenance-1'
           AND hash = '9e32a029ae7f57dedab2b1ec65fb4de81ae8316cba1622146560745123e15756')
     OR EXISTS (SELECT FROM maintenance.catalog_migration WHERE version = 'package-c-lifecycle-foundation-1')
     OR to_regprocedure('public.manage_account(text,text,text,text,text)') IS NOT NULL
     OR to_regclass('maintenance.lifecycle_fixture') IS NOT NULL
     OR to_regclass('maintenance.lifecycle_clearance') IS NOT NULL THEN
    RAISE EXCEPTION 'Protected lifecycle baseline required';
  END IF;
END $check$;

ALTER TABLE public."user" ADD COLUMN suspended boolean NOT NULL DEFAULT false;
REVOKE INSERT, DELETE ON public."user" FROM azurapc_runtime;
GRANT INSERT(id,name,email,email_verified,image,role,created_at,updated_at)
  ON public."user" TO azurapc_runtime;

-- The normal adapter already has SELECT and column UPDATE for the SHARE lock.
-- No elevated owner, no executable account-management routine or executor login.
CREATE FUNCTION maintenance.guard_session_account() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $guard$
BEGIN
  PERFORM 1 FROM public."user" WHERE id = NEW.user_id AND NOT suspended FOR SHARE;
  IF NOT FOUND THEN
    RAISE insufficient_privilege USING MESSAGE = 'Account unavailable';
  END IF;
  RETURN NEW;
END $guard$;
REVOKE ALL ON FUNCTION maintenance.guard_session_account() FROM PUBLIC, azurapc_runtime;
CREATE TRIGGER guard_session_account BEFORE INSERT OR UPDATE OF user_id ON public.session
  FOR EACH ROW EXECUTE FUNCTION maintenance.guard_session_account();

CREATE TABLE maintenance.lifecycle_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id text NOT NULL, target_id text NOT NULL,
  action text NOT NULL CHECK (action IN ('self_delete','delete','suspend','restore','revoke')),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500 AND reason !~ '[[:cntrl:]]')
);
CREATE TRIGGER immutable_lifecycle_audit BEFORE UPDATE OR DELETE ON maintenance.lifecycle_audit
  FOR EACH ROW EXECUTE FUNCTION catalog.immutable_review();
REVOKE ALL ON maintenance.lifecycle_audit FROM PUBLIC, azurapc_runtime;
REVOKE ALL ON SEQUENCE maintenance.lifecycle_audit_id_seq FROM PUBLIC, azurapc_runtime;
