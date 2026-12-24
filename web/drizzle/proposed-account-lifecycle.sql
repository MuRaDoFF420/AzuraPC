-- Rehearsal of a forward migration. Not a persistent installer or startup script.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
DO $$ BEGIN
 IF current_database() <> 'azurapc_phase2a_test' OR session_user <> 'test_owner' THEN
   RAISE EXCEPTION 'Disposable fixture required';
 END IF;
END $$;
SELECT pg_advisory_xact_lock(3001001);

-- Only the test runner provisions a temporary login for the executor. It has no
-- table privileges. The normal auth adapter cannot invoke the erasure routine.
CREATE ROLE azurapc_lifecycle_executor NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE azurapc_lifecycle_owner NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT CONNECT ON DATABASE azurapc_phase2a_test TO azurapc_lifecycle_executor;
GRANT USAGE ON SCHEMA public TO azurapc_lifecycle_executor;
GRANT USAGE ON SCHEMA public, maintenance, workspace, catalog TO azurapc_lifecycle_owner;

ALTER TABLE public."user" ADD COLUMN suspended boolean NOT NULL DEFAULT false;
REVOKE DELETE, INSERT ON public."user" FROM azurapc_runtime;
GRANT INSERT(id,name,email,email_verified,image,role,created_at,updated_at) ON public."user" TO azurapc_runtime;
CREATE TABLE maintenance.lifecycle_fixture (db name PRIMARY KEY);
CREATE TABLE maintenance.lifecycle_clearance (
 user_id text PRIMARY KEY REFERENCES public."user" ON DELETE CASCADE,
 retention_clear boolean NOT NULL, holds_clear boolean NOT NULL, backups_clear boolean NOT NULL DEFAULT false
);
CREATE TABLE maintenance.lifecycle_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 actor_id text NOT NULL, target_id text NOT NULL,
 action text NOT NULL CHECK(action IN ('self_delete','delete','suspend','restore','revoke')),
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 500)
);
CREATE TRIGGER immutable_lifecycle_audit BEFORE UPDATE OR DELETE ON maintenance.lifecycle_audit
 FOR EACH ROW EXECUTE FUNCTION catalog.immutable_review();
REVOKE ALL ON maintenance.lifecycle_fixture, maintenance.lifecycle_clearance, maintenance.lifecycle_audit FROM PUBLIC, azurapc_runtime;
GRANT SELECT, UPDATE(db) ON maintenance.lifecycle_fixture TO azurapc_lifecycle_owner;
GRANT SELECT, UPDATE(user_id) ON maintenance.lifecycle_clearance TO azurapc_lifecycle_owner;
GRANT INSERT(actor_id,target_id,action,reason), SELECT(actor_id) ON maintenance.lifecycle_audit TO azurapc_lifecycle_owner;
GRANT SELECT(user_id) ON maintenance.admin_assignment TO azurapc_lifecycle_owner;
GRANT SELECT(actor_id) ON catalog.store_product_audit, catalog.product_image_object TO azurapc_lifecycle_owner;
GRANT SELECT(submitted_by) ON catalog.candidate TO azurapc_lifecycle_owner;
GRANT SELECT(reason) ON catalog.review_event TO azurapc_lifecycle_owner;
GRANT SELECT(id,role,email,suspended), UPDATE(suspended,updated_at), DELETE ON public."user" TO azurapc_lifecycle_owner;
GRANT SELECT(id,user_id,expires_at), UPDATE(updated_at), DELETE ON public.session TO azurapc_lifecycle_owner;
GRANT SELECT(id,provider_id,user_id,account_id,updated_at), UPDATE(updated_at) ON public.account TO azurapc_lifecycle_owner;
GRANT SELECT(identifier,value), DELETE ON public.verification TO azurapc_lifecycle_owner;

-- Only this NOLOGIN function owner sees the one locked customer's builds.
GRANT SELECT(owner_id), DELETE ON workspace.saved_build TO azurapc_lifecycle_owner;
CREATE POLICY lifecycle_build_read ON workspace.saved_build FOR SELECT TO azurapc_lifecycle_owner
 USING (owner_id=current_setting('azurapc.erasure_target',true));
CREATE POLICY lifecycle_build_delete ON workspace.saved_build FOR DELETE TO azurapc_lifecycle_owner
 USING (owner_id=current_setting('azurapc.erasure_target',true));

-- Better Auth 1.7.14: password/deletion challenges carry an exact user ID;
-- OAuth linking stores JSON link.userId. No fuzzy email/token matching.
-- Ordinary OAuth sign-in state is unowned. Fail closed on unknown formats.
CREATE FUNCTION maintenance.verification_owner(k text,v text) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE data jsonb;
BEGIN
 IF (k LIKE 'reset-password:_%' OR k LIKE 'delete-account-_%') AND length(v)>0 THEN RETURN v; END IF;
 IF k LIKE 'auth-state:_%' AND v IS JSON OBJECT WITH UNIQUE KEYS THEN
   data := v::jsonb;
   IF NOT data ? 'link' AND k='auth-state:'||(data->>'oauthState') THEN RETURN NULL; END IF;
   IF jsonb_typeof(data#>'{link,userId}')='string' AND length(data#>>'{link,userId}')>0
     THEN RETURN data#>>'{link,userId}'; END IF;
 END IF;
 RAISE EXCEPTION 'Verification review required' USING ERRCODE='AZ001';
END $$;
REVOKE ALL ON FUNCTION maintenance.verification_owner(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION maintenance.verification_owner(text,text) TO azurapc_lifecycle_owner;

-- SHARE conflicts with lifecycle's UPDATE row lock, including during concurrent sign-in.
CREATE FUNCTION maintenance.guard_session_account() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE owner_id text; paused boolean;
BEGIN
 IF TG_TABLE_NAME='verification' THEN
   owner_id := maintenance.verification_owner(NEW.identifier,NEW.value);
   IF owner_id IS NULL THEN RETURN NEW; END IF;
 ELSE
   owner_id := NEW.user_id;
 END IF;
 SELECT suspended INTO paused FROM public."user" WHERE id=owner_id FOR SHARE;
 IF NOT FOUND AND TG_TABLE_NAME='session' THEN
   RAISE foreign_key_violation USING MESSAGE='Session owner required';
 END IF;
 IF paused IS DISTINCT FROM false THEN RAISE insufficient_privilege USING MESSAGE='Account unavailable'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION maintenance.guard_session_account() FROM PUBLIC, azurapc_runtime;
CREATE TRIGGER guard_session_account BEFORE INSERT OR UPDATE OF user_id ON public.session
 FOR EACH ROW EXECUTE FUNCTION maintenance.guard_session_account();
CREATE TRIGGER guard_verification_account BEFORE INSERT OR UPDATE OF identifier,value ON public.verification
 FOR EACH ROW EXECUTE FUNCTION maintenance.guard_session_account();

-- Proof is checked by the application. The binding ensures the provider row
-- that was checked is still current under lock. Admin deletion binds the email.
CREATE FUNCTION public.manage_account(session_id text,target_id text,action text,reason text,binding text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor text; actor_role text; victim text; address text; paused boolean; expected text;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' OR current_database() <> 'azurapc_phase2a_test'
 OR NOT EXISTS (SELECT 1 FROM maintenance.lifecycle_fixture WHERE db=current_database() FOR SHARE) THEN
   RAISE insufficient_privilege USING MESSAGE='Disposable fixture required';
 END IF;
 IF $3 IS NULL OR $3 NOT IN ('self_delete','delete','suspend','restore','revoke')
    OR coalesce(length(btrim($4)),0) NOT BETWEEN 1 AND 500 OR $4 !~ '[^[:space:]]' OR $4 ~ '[[:cntrl:]]' THEN
   RAISE invalid_parameter_value USING MESSAGE='Invalid account action';
 END IF;
 -- Same order as workspace writes. Serialize before rechecking the session.
 PERFORM pg_advisory_xact_lock(hashtextextended($2,7342));
 SELECT u.id,u.role::text INTO actor,actor_role FROM public.session s JOIN public."user" u ON u.id=s.user_id
 WHERE s.id=$1 AND s.expires_at>clock_timestamp() AND NOT u.suspended FOR UPDATE OF u,s;
 IF NOT FOUND OR ($3='self_delete' AND (actor_role<>'customer' OR $2 IS DISTINCT FROM actor))
    OR ($3<>'self_delete' AND (actor_role<>'admin' OR actor=$2)) THEN RAISE insufficient_privilege; END IF;
 victim := CASE WHEN $3='self_delete' THEN actor ELSE $2 END;
 -- Never count and then mutate administrators: no privileged target is eligible.
 SELECT email,suspended INTO address,paused FROM public."user" WHERE id=victim AND role='customer' FOR UPDATE;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.session WHERE id=$1 AND user_id=actor AND expires_at>clock_timestamp())
 THEN RAISE insufficient_privilege; END IF;
 IF ($3='suspend' AND paused) OR ($3='restore' AND NOT paused) THEN RAISE serialization_failure; END IF;
 IF $3 IN ('delete','self_delete') THEN
   IF $3='delete' THEN
     IF $5 IS DISTINCT FROM address THEN RAISE insufficient_privilege; END IF;
   ELSE
     SELECT CASE a.provider_id
       WHEN 'credential' THEN 'credential:'||a.id||':'||extract(epoch FROM a.updated_at)::text
       WHEN 'google' THEN 'google:'||a.id||':'||a.account_id END INTO expected
     FROM public.account a WHERE a.user_id=victim
     ORDER BY (a.provider_id='credential') DESC,a.id LIMIT 1 FOR UPDATE;
     IF expected IS NULL OR $5 IS DISTINCT FROM expected THEN RAISE insufficient_privilege; END IF;
   END IF;
   PERFORM 1 FROM maintenance.lifecycle_clearance
     WHERE user_id=victim AND retention_clear AND holds_clear AND backups_clear FOR UPDATE;
   IF NOT FOUND OR EXISTS(SELECT 1 FROM maintenance.admin_assignment WHERE user_id=victim)
     OR EXISTS(SELECT 1 FROM maintenance.lifecycle_audit a WHERE a.actor_id=victim)
     OR EXISTS(SELECT 1 FROM catalog.store_product_audit WHERE actor_id=victim)
     OR EXISTS(SELECT 1 FROM catalog.product_image_object WHERE actor_id=victim)
     OR EXISTS(SELECT 1 FROM catalog.candidate WHERE submitted_by=victim)
     OR EXISTS(SELECT 1 FROM catalog.review_event e WHERE
       CASE WHEN e.reason IS JSON OBJECT THEN e.reason::jsonb->>'ownerUserId'=victim ELSE false END)
   THEN RAISE EXCEPTION 'Owner clearance required' USING ERRCODE='AZ001'; END IF;
   PERFORM set_config('azurapc.erasure_target',victim,true);
   DELETE FROM public.verification WHERE maintenance.verification_owner(identifier,value)=victim;
   -- Only existing build-item and auth FKs cascade. Any quote/review FK
   -- still vetoes the whole statement, including verification/build cleanup.
   DELETE FROM workspace.saved_build WHERE owner_id=victim;
   DELETE FROM public."user" WHERE id=victim;
   IF NOT FOUND THEN RAISE serialization_failure; END IF;
 ELSE
   IF $3 IN ('suspend','restore') THEN UPDATE public."user" SET suspended=($3='suspend'),updated_at=clock_timestamp() WHERE id=victim; END IF;
   IF $3 IN ('suspend','revoke') THEN DELETE FROM public.session WHERE user_id=victim; END IF;
 END IF;
 INSERT INTO maintenance.lifecycle_audit(actor_id,target_id,action,reason)
 VALUES(actor,victim,$3,CASE WHEN $3='self_delete' THEN 'customer_request' ELSE btrim($4) END);
END $$;
GRANT CREATE ON SCHEMA public,maintenance TO azurapc_lifecycle_owner;
ALTER FUNCTION maintenance.guard_session_account() OWNER TO azurapc_lifecycle_owner;
ALTER FUNCTION public.manage_account(text,text,text,text,text) OWNER TO azurapc_lifecycle_owner;
REVOKE CREATE ON SCHEMA public,maintenance FROM azurapc_lifecycle_owner;
REVOKE ALL ON FUNCTION public.manage_account(text,text,text,text,text) FROM PUBLIC,azurapc_runtime;
GRANT EXECUTE ON FUNCTION public.manage_account(text,text,text,text,text) TO azurapc_lifecycle_executor;
COMMIT;
