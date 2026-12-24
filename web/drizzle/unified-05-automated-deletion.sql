-- Forward-only automated erasure for ordinary customers.
-- Historical lifecycle_clearance records remain immutable operational evidence;
-- they are neither read nor accepted as a customer-erasure authorization.
DO $guard$
BEGIN
  IF to_regrole('azurapc_lifecycle_owner') IS NULL
     OR to_regrole('azurapc_lifecycle_executor') IS NULL
     OR to_regclass('maintenance.hold_record') IS NULL
     OR to_regclass('maintenance.withdrawal') IS NULL
     OR to_regclass('public.runtime_approval') IS NULL
  THEN RAISE EXCEPTION 'Unified lifecycle and protection baseline required'; END IF;
END $guard$;

CREATE ROLE azurapc_backup_officer NOLOGIN NOINHERIT NOBYPASSRLS;
DO $$ BEGIN EXECUTE format('GRANT CONNECT ON DATABASE %I TO azurapc_backup_officer', current_database()); END $$;

-- A backup officer may attest only an actual isolated restore rehearsal. The
-- backup_copy reference pins that attestation to an immutable local snapshot.
CREATE TABLE maintenance.backup_restore_verification (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  copy_id uuid NOT NULL REFERENCES maintenance.backup_copy(id),
  evidence uuid NOT NULL,
  verified_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  CHECK (expires_at > verified_at AND expires_at <= verified_at + interval '31 days')
);
CREATE INDEX backup_restore_verification_current
  ON maintenance.backup_restore_verification (expires_at DESC, verified_at DESC);
CREATE TRIGGER immutable_backup_restore_verification
  BEFORE UPDATE OR DELETE ON maintenance.backup_restore_verification
  FOR EACH ROW EXECUTE FUNCTION public.reject_evidence_change();
REVOKE ALL ON maintenance.backup_restore_verification FROM PUBLIC, azurapc_runtime, azurapc_lifecycle_executor;
GRANT USAGE ON SCHEMA maintenance TO azurapc_backup_officer;
GRANT INSERT(copy_id,evidence,expires_at) ON maintenance.backup_restore_verification TO azurapc_backup_officer;
GRANT REFERENCES(id) ON maintenance.backup_copy TO azurapc_backup_officer;
GRANT SELECT ON maintenance.backup_restore_verification TO azurapc_lifecycle_owner;
GRANT SELECT(subject,kind) ON maintenance.withdrawal TO azurapc_lifecycle_owner;

-- This scoped RLS policy exposes only the subject presently locked by the
-- security-definer erasure operation; it is not a customer or runtime grant.
GRANT SELECT(owner_id) ON workspace.quote_request TO azurapc_lifecycle_owner;
CREATE POLICY lifecycle_quote_read ON workspace.quote_request FOR SELECT TO azurapc_lifecycle_owner
  USING (owner_id = current_setting('azurapc.erasure_target', true));

-- The web executor receives exactly this self-service entry point. It takes
-- the same row/advisory locks as protected_account, then determines clearance
-- from authoritative state in this transaction. Exceptional state is retained
-- for an operator instead of being silently erased.
CREATE FUNCTION public.automated_customer_delete(s text, target text, binding text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor text; actor_role text; expected text;
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed'
     OR target IS NULL OR binding IS NULL
  THEN RAISE insufficient_privilege; END IF;
  -- Do not accept a caller-supplied stale session in a race with the route's
  -- credential/Google proof: verify the fresh session while it is locked.
  IF NOT EXISTS(SELECT FROM public.runtime_approval WHERE lifecycle AND deletion
    AND approved_at <= clock_timestamp()) THEN RAISE insufficient_privilege; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(target,7342));
  SELECT u.id,u.role::text INTO actor,actor_role
  FROM public.session ss JOIN public."user" u ON u.id=ss.user_id
  WHERE ss.id=s AND ss.expires_at>clock_timestamp() AND NOT u.suspended
    AND ss.created_at BETWEEN clock_timestamp()-interval '15 minutes' AND clock_timestamp()
  FOR UPDATE OF u,ss;
  IF NOT FOUND OR actor_role<>'customer' OR actor<>target THEN RAISE insufficient_privilege; END IF;
  SELECT CASE a.provider_id WHEN 'credential' THEN 'credential:'||a.id||':'||extract(epoch FROM a.updated_at)::text
    WHEN 'google' THEN 'google:'||a.id||':'||a.account_id END INTO expected
  FROM public.account a WHERE a.user_id=target ORDER BY (a.provider_id='credential') DESC,a.id LIMIT 1 FOR UPDATE;
  IF expected IS NULL OR binding IS DISTINCT FROM expected THEN RAISE insufficient_privilege; END IF;

  PERFORM set_config('azurapc.erasure_target', target, true);
  -- A current restore rehearsal, active holds, commercial/administrative
  -- history and any other protected history make the request exceptional.
  PERFORM 1 FROM maintenance.backup_restore_verification
    WHERE expires_at > clock_timestamp() ORDER BY verified_at DESC LIMIT 1;
  IF NOT FOUND
     OR EXISTS(SELECT FROM maintenance.hold_record h WHERE h.subject=target
       AND NOT EXISTS(SELECT FROM maintenance.hold_release r WHERE r.id=h.id))
     OR EXISTS(SELECT FROM workspace.quote_request WHERE owner_id=target)
     OR EXISTS(SELECT FROM maintenance.admin_assignment WHERE user_id=target)
     OR EXISTS(SELECT FROM maintenance.lifecycle_audit WHERE actor_id=target)
     OR EXISTS(SELECT FROM catalog.store_product_audit WHERE actor_id=target)
     OR EXISTS(SELECT FROM catalog.product_image_object WHERE actor_id=target)
     OR EXISTS(SELECT FROM catalog.candidate WHERE submitted_by=target)
     OR EXISTS(SELECT FROM catalog.review_event e WHERE
       CASE WHEN e.reason IS JSON OBJECT THEN e.reason::jsonb->>'ownerUserId'=target ELSE false END)
  THEN RAISE EXCEPTION 'Operator review required' USING ERRCODE='AZ001'; END IF;

  DELETE FROM public.verification WHERE maintenance.verification_owner(identifier,value)=target;
  DELETE FROM workspace.saved_build WHERE owner_id=target;
  DELETE FROM public.document_receipt WHERE user_id=target;
  DELETE FROM public."user" WHERE id=target;
  IF NOT FOUND THEN RAISE serialization_failure; END IF;
  -- The user-delete trigger records the immutable withdrawal in this same
  -- transaction; a failed insert rolls the account deletion back.
  INSERT INTO maintenance.lifecycle_audit(actor_id,target_id,action,reason)
    VALUES(actor,target,'self_delete','customer_request');
END $$;

-- Backup-only, offline replay for a restored local copy. It has no route and
-- will refuse held/non-customer records before the restored copy can serve.
CREATE FUNCTION maintenance.replay_erasure_withdrawals() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE item record; applied integer:=0;
BEGIN
  FOR item IN SELECT DISTINCT subject FROM maintenance.withdrawal WHERE kind='erase' ORDER BY subject LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(item.subject,7342));
    IF EXISTS(SELECT FROM maintenance.hold_record h WHERE h.subject=item.subject
       AND NOT EXISTS(SELECT FROM maintenance.hold_release r WHERE r.id=h.id)) THEN
      RAISE EXCEPTION 'Held subject requires operator review' USING ERRCODE='AZ001';
    END IF;
    IF EXISTS(SELECT FROM public."user" WHERE id=item.subject AND role<>'customer') THEN
      RAISE EXCEPTION 'Protected restored subject' USING ERRCODE='AZ001';
    END IF;
    IF EXISTS(SELECT FROM public."user" WHERE id=item.subject) THEN
      PERFORM set_config('azurapc.erasure_target', item.subject, true);
      DELETE FROM public.verification WHERE maintenance.verification_owner(identifier,value)=item.subject;
      DELETE FROM workspace.saved_build WHERE owner_id=item.subject;
      DELETE FROM public.document_receipt WHERE user_id=item.subject;
      DELETE FROM public."user" WHERE id=item.subject;
      applied:=applied+1;
    END IF;
  END LOOP;
  RETURN applied;
END $$;
ALTER FUNCTION public.automated_customer_delete(text,text,text) OWNER TO azurapc_lifecycle_owner;
ALTER FUNCTION maintenance.replay_erasure_withdrawals() OWNER TO azurapc_lifecycle_owner;
REVOKE ALL ON FUNCTION public.automated_customer_delete(text,text,text)
  FROM PUBLIC, azurapc_runtime;
GRANT EXECUTE ON FUNCTION public.automated_customer_delete(text,text,text)
  TO azurapc_lifecycle_executor;
REVOKE ALL ON FUNCTION maintenance.replay_erasure_withdrawals()
  FROM PUBLIC, azurapc_runtime, azurapc_lifecycle_executor;
GRANT EXECUTE ON FUNCTION maintenance.replay_erasure_withdrawals() TO azurapc_backup_officer;
