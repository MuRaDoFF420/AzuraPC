-- Disposable overlay only. Depends on proposed-account-lifecycle and completion 01-02.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN IF current_database()<>'azurapc_phase2a_test' THEN RAISE insufficient_privilege; END IF; END $$;
CREATE ROLE azurapc_hold_officer NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE azurapc_release_officer NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE TABLE maintenance.hold_record(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject text NOT NULL,
 reason text NOT NULL CHECK(reason IN ('legal','dispute','security')),
 authority name NOT NULL DEFAULT session_user, placed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE maintenance.hold_release(
 id uuid PRIMARY KEY REFERENCES maintenance.hold_record(id), decision uuid NOT NULL,
 authority name NOT NULL DEFAULT session_user, released_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE maintenance.withdrawal(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('erase','google_unlink','suspend','restore','revoke','credential_change')),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE maintenance.backup_copy(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), captured_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE maintenance.backup_disposal(
 copy_id uuid PRIMARY KEY REFERENCES maintenance.backup_copy(id), evidence uuid NOT NULL,
 confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE maintenance.provider_resolution(
 event_id uuid PRIMARY KEY REFERENCES maintenance.withdrawal(id), evidence uuid NOT NULL,
 confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE VIEW maintenance.pending_erasure AS
 SELECT b.id copy_id,w.id event_id,b.captured_at FROM maintenance.backup_copy b
 JOIN maintenance.withdrawal w ON w.kind='erase' AND b.captured_at<=w.recorded_at
 WHERE NOT EXISTS(SELECT FROM maintenance.backup_disposal d WHERE d.copy_id=b.id);
CREATE VIEW maintenance.pending_provider AS
 SELECT w.id,w.subject,w.recorded_at FROM maintenance.withdrawal w WHERE kind='google_unlink'
 AND NOT EXISTS(SELECT FROM maintenance.provider_resolution p WHERE p.event_id=w.id);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['hold_record','hold_release','withdrawal','backup_copy','backup_disposal','provider_resolution'] LOOP
  EXECUTE format('REVOKE ALL ON maintenance.%I FROM PUBLIC,azurapc_runtime,azurapc_lifecycle_executor',t);
  EXECUTE format('CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON maintenance.%I FOR EACH ROW EXECUTE FUNCTION public.reject_evidence_change()',t);
 END LOOP;
END $$;
GRANT USAGE ON SCHEMA maintenance TO azurapc_hold_officer,azurapc_release_officer;
GRANT INSERT(id,subject,reason) ON maintenance.hold_record TO azurapc_hold_officer;
GRANT INSERT(id,decision) ON maintenance.hold_release TO azurapc_release_officer;
CREATE FUNCTION maintenance.lock_hold() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target text;
BEGIN
 IF TG_TABLE_NAME='hold_record' THEN target:=NEW.subject;
 ELSE SELECT subject INTO STRICT target FROM maintenance.hold_record WHERE id=NEW.id; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(target,7342));
 IF NOT EXISTS(SELECT FROM public."user" WHERE id=target FOR SHARE) THEN RAISE foreign_key_violation; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION maintenance.lock_hold() FROM PUBLIC;
CREATE TRIGGER lock_hold BEFORE INSERT ON maintenance.hold_record FOR EACH ROW EXECUTE FUNCTION maintenance.lock_hold();
CREATE TRIGGER lock_release BEFORE INSERT ON maintenance.hold_release FOR EACH ROW EXECUTE FUNCTION maintenance.lock_hold();
CREATE FUNCTION maintenance.record_withdrawal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_TABLE_NAME='account' THEN
   IF TG_OP='DELETE' AND OLD.provider_id='google' THEN
     INSERT INTO maintenance.withdrawal(subject,kind) VALUES(OLD.user_id,'google_unlink');
   ELSIF TG_OP='UPDATE' AND OLD.password IS DISTINCT FROM NEW.password THEN
     INSERT INTO maintenance.withdrawal(subject,kind) VALUES(OLD.user_id,'credential_change');
     DELETE FROM public.session WHERE user_id=OLD.user_id;
   END IF;
 ELSIF TG_OP='DELETE' THEN
   IF OLD.role<>'customer' OR EXISTS(SELECT FROM maintenance.hold_record h WHERE subject=OLD.id
      AND NOT EXISTS(SELECT FROM maintenance.hold_release r WHERE r.id=h.id))
   THEN RAISE EXCEPTION 'Protected subject' USING ERRCODE='AZ001'; END IF;
   INSERT INTO maintenance.withdrawal(subject,kind) VALUES(OLD.id,'erase');
 ELSE
   INSERT INTO maintenance.withdrawal(subject,kind) VALUES(NEW.target_id,NEW.action);
   IF NEW.action IN ('suspend','revoke') THEN
     DELETE FROM public.verification WHERE maintenance.verification_owner(identifier,value)=NEW.target_id;
   END IF;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION maintenance.record_withdrawal() FROM PUBLIC;
CREATE TRIGGER record_provider AFTER DELETE OR UPDATE OF password ON public.account FOR EACH ROW EXECUTE FUNCTION maintenance.record_withdrawal();
CREATE TRIGGER record_erasure AFTER DELETE ON public."user" FOR EACH ROW EXECUTE FUNCTION maintenance.record_withdrawal();
CREATE TRIGGER record_access AFTER INSERT ON maintenance.lifecycle_audit FOR EACH ROW
 WHEN (NEW.action IN ('suspend','restore','revoke')) EXECUTE FUNCTION maintenance.record_withdrawal();
ALTER FUNCTION maintenance.verification_owner(text,text) RENAME TO legacy_verification_owner;
CREATE FUNCTION maintenance.verification_owner(k text,v text) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
BEGIN
 IF k='az-rate' AND v ~ '^[0-9]+$' THEN RETURN NULL; END IF;
 IF k ~ '^az-reset:[0-9a-f]{64}$' AND v ~ '^[^:]+:[0-9a-f]{64}$' THEN RETURN split_part(v,':',1); END IF;
 RETURN maintenance.legacy_verification_owner(k,v);
END $$;
REVOKE ALL ON FUNCTION maintenance.verification_owner(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION maintenance.verification_owner(text,text) TO azurapc_lifecycle_owner;
REVOKE EXECUTE ON FUNCTION public.manage_account(text,text,text,text,text) FROM azurapc_lifecycle_executor;
GRANT SELECT(created_at) ON public.session TO azurapc_lifecycle_owner;
CREATE FUNCTION public.protected_account(s text,target text,op text,reason text,binding text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF op IS NULL OR op NOT IN ('self_delete','suspend','restore','revoke')
 OR reason IS NULL OR reason NOT IN ('customer_request','security_review','review_complete')
 THEN RAISE insufficient_privilege; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(target,7342));
 IF NOT EXISTS(SELECT FROM public.session WHERE id=s AND created_at BETWEEN clock_timestamp()-interval '15 minutes' AND clock_timestamp() FOR UPDATE)
 THEN RAISE insufficient_privilege; END IF;
 PERFORM public.manage_account(s,target,op,reason,binding);
END $$;
GRANT CREATE ON SCHEMA public TO azurapc_lifecycle_owner;
ALTER FUNCTION public.protected_account(text,text,text,text,text) OWNER TO azurapc_lifecycle_owner;
REVOKE CREATE ON SCHEMA public FROM azurapc_lifecycle_owner;
REVOKE ALL ON FUNCTION public.protected_account(text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.protected_account(text,text,text,text,text) TO azurapc_lifecycle_executor;
COMMIT;
