-- PG16, inside a locked migration transaction. No existing identity is modified.
CREATE ROLE azurapc_lifecycle_executor NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE azurapc_lifecycle_owner NOLOGIN NOINHERIT NOBYPASSRLS;
DO $$ BEGIN EXECUTE format('GRANT CONNECT ON DATABASE %I TO azurapc_lifecycle_executor',current_database()); END $$;
GRANT USAGE ON SCHEMA public TO azurapc_lifecycle_executor;
GRANT USAGE ON SCHEMA public,maintenance,workspace,catalog TO azurapc_lifecycle_owner;
GRANT SELECT(lifecycle,deletion,approved_at) ON public.runtime_approval TO azurapc_lifecycle_owner;
ALTER TABLE public."user" ADD COLUMN suspended boolean NOT NULL DEFAULT false;
REVOKE DELETE,INSERT ON public."user" FROM azurapc_runtime;
GRANT INSERT(id,name,email,email_verified,image,role,created_at,updated_at) ON public."user" TO azurapc_runtime;
CREATE TABLE maintenance.lifecycle_clearance (
 user_id text PRIMARY KEY REFERENCES public."user" ON DELETE CASCADE,
 retention_clear boolean NOT NULL, holds_clear boolean NOT NULL, backups_clear boolean NOT NULL DEFAULT false,
 expires_at timestamptz NOT NULL DEFAULT (clock_timestamp()+interval '15 minutes')
);
CREATE TABLE maintenance.lifecycle_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 actor_id text NOT NULL, target_id text NOT NULL,
 action text NOT NULL CHECK(action IN ('self_delete','suspend','restore','revoke')),
 reason text NOT NULL CHECK(reason IN ('security_review','customer_request','review_complete'))
);
CREATE TRIGGER immutable_lifecycle_audit BEFORE UPDATE OR DELETE ON maintenance.lifecycle_audit
 FOR EACH ROW EXECUTE FUNCTION public.reject_evidence_change();
REVOKE ALL ON maintenance.lifecycle_clearance,maintenance.lifecycle_audit FROM PUBLIC,azurapc_runtime,azurapc_lifecycle_executor;
GRANT SELECT, UPDATE(user_id) ON maintenance.lifecycle_clearance TO azurapc_lifecycle_owner;
GRANT INSERT(actor_id,target_id,action,reason), SELECT(actor_id) ON maintenance.lifecycle_audit TO azurapc_lifecycle_owner;
GRANT SELECT(user_id) ON maintenance.admin_assignment TO azurapc_lifecycle_owner;
GRANT SELECT(actor_id) ON catalog.store_product_audit,catalog.product_image_object TO azurapc_lifecycle_owner;
GRANT SELECT(submitted_by) ON catalog.candidate TO azurapc_lifecycle_owner;
GRANT SELECT(reason) ON catalog.review_event TO azurapc_lifecycle_owner;
GRANT SELECT(id,role,suspended), UPDATE(suspended,updated_at), DELETE ON public."user" TO azurapc_lifecycle_owner;
GRANT SELECT(id,user_id,expires_at,created_at), UPDATE(updated_at), DELETE ON public.session TO azurapc_lifecycle_owner;
GRANT SELECT(id,provider_id,user_id,account_id,updated_at), UPDATE(updated_at) ON public.account TO azurapc_lifecycle_owner;
GRANT SELECT(identifier,value), DELETE ON public.verification TO azurapc_lifecycle_owner;
GRANT SELECT(user_id), DELETE ON public.document_receipt TO azurapc_lifecycle_owner;
GRANT SELECT(owner_id), DELETE ON workspace.saved_build TO azurapc_lifecycle_owner;
CREATE POLICY lifecycle_build_read ON workspace.saved_build FOR SELECT TO azurapc_lifecycle_owner
 USING (owner_id=current_setting('azurapc.erasure_target',true));
CREATE POLICY lifecycle_build_delete ON workspace.saved_build FOR DELETE TO azurapc_lifecycle_owner
 USING (owner_id=current_setting('azurapc.erasure_target',true));

CREATE FUNCTION maintenance.verification_owner(k text,v text) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE data jsonb;
BEGIN
 IF k='az-rate' AND v ~ '^[0-9]+$' THEN RETURN NULL; END IF;
 IF k ~ '^az-reset:[0-9a-f]{64}$' AND v ~ '^[^:]+:[0-9a-f]{64}$' THEN RETURN split_part(v,':',1); END IF;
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

CREATE FUNCTION maintenance.guard_session_account() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE subject text; paused boolean;
BEGIN
 IF TG_TABLE_NAME='verification' THEN
   subject:=maintenance.verification_owner(NEW.identifier,NEW.value);
   IF subject IS NULL THEN RETURN NEW; END IF;
 ELSE subject:=NEW.user_id; END IF;
 SELECT suspended INTO paused FROM public."user" WHERE id=subject FOR SHARE;
 IF paused IS DISTINCT FROM false THEN RAISE insufficient_privilege; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION maintenance.guard_session_account() FROM PUBLIC;
CREATE TRIGGER guard_session_account BEFORE INSERT OR UPDATE OF user_id ON public.session
 FOR EACH ROW EXECUTE FUNCTION maintenance.guard_session_account();
CREATE TRIGGER guard_verification_account BEFORE INSERT OR UPDATE OF identifier,value ON public.verification
 FOR EACH ROW EXECUTE FUNCTION maintenance.guard_session_account();

CREATE FUNCTION public.protected_account(s text,target text,op text,reason text,binding text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor text; actor_role text; paused boolean; expected text;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' OR op IS NULL OR target IS NULL
    OR op NOT IN ('self_delete','suspend','restore','revoke') OR reason IS NULL
    OR reason NOT IN ('customer_request','security_review','review_complete')
 THEN RAISE insufficient_privilege; END IF;
 IF NOT EXISTS(SELECT FROM public.runtime_approval WHERE lifecycle AND approved_at<=clock_timestamp()
   AND (op<>'self_delete' OR deletion)) THEN RAISE insufficient_privilege; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(target,7342));
 SELECT u.id,u.role::text INTO actor,actor_role FROM public.session ss JOIN public."user" u ON u.id=ss.user_id
 WHERE ss.id=s AND ss.expires_at>clock_timestamp() AND NOT u.suspended
 AND ss.created_at BETWEEN clock_timestamp()-interval '15 minutes' AND clock_timestamp() FOR UPDATE OF u,ss;
 IF NOT FOUND OR (op='self_delete' AND (actor_role<>'customer' OR target<>actor))
   OR (op<>'self_delete' AND (actor_role<>'admin' OR actor=target)) THEN RAISE insufficient_privilege; END IF;
 SELECT suspended INTO paused FROM public."user" WHERE id=target AND role='customer' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT FROM public.session WHERE id=s AND expires_at>clock_timestamp()
   AND created_at>=clock_timestamp()-interval '15 minutes') THEN RAISE insufficient_privilege; END IF;
 IF (op='suspend' AND paused) OR (op='restore' AND NOT paused) THEN RAISE serialization_failure; END IF;
 IF op='self_delete' THEN
   SELECT CASE a.provider_id WHEN 'credential' THEN 'credential:'||a.id||':'||extract(epoch FROM a.updated_at)::text
     WHEN 'google' THEN 'google:'||a.id||':'||a.account_id END INTO expected
   FROM public.account a WHERE a.user_id=target ORDER BY (a.provider_id='credential') DESC,a.id LIMIT 1 FOR UPDATE;
   IF expected IS NULL OR binding IS DISTINCT FROM expected THEN RAISE insufficient_privilege; END IF;
   PERFORM 1 FROM maintenance.lifecycle_clearance WHERE user_id=target AND retention_clear AND holds_clear
     AND backups_clear AND expires_at>clock_timestamp() FOR UPDATE;
   IF NOT FOUND OR EXISTS(SELECT FROM maintenance.admin_assignment WHERE user_id=target)
     OR EXISTS(SELECT FROM maintenance.lifecycle_audit WHERE actor_id=target)
     OR EXISTS(SELECT FROM catalog.store_product_audit WHERE actor_id=target)
     OR EXISTS(SELECT FROM catalog.product_image_object WHERE actor_id=target)
     OR EXISTS(SELECT FROM catalog.candidate WHERE submitted_by=target)
     OR EXISTS(SELECT FROM catalog.review_event e WHERE
       CASE WHEN e.reason IS JSON OBJECT THEN e.reason::jsonb->>'ownerUserId'=target ELSE false END)
   THEN RAISE EXCEPTION 'Owner clearance required' USING ERRCODE='AZ001'; END IF;
   PERFORM set_config('azurapc.erasure_target',target,true);
   DELETE FROM public.verification WHERE maintenance.verification_owner(identifier,value)=target;
   DELETE FROM workspace.saved_build WHERE owner_id=target;
   DELETE FROM public.document_receipt WHERE user_id=target;
   DELETE FROM public."user" WHERE id=target;
   IF NOT FOUND THEN RAISE serialization_failure; END IF;
 ELSE
   IF op IN ('suspend','restore') THEN UPDATE public."user" SET suspended=(op='suspend'),updated_at=clock_timestamp() WHERE id=target; END IF;
   IF op IN ('suspend','revoke') THEN DELETE FROM public.session WHERE user_id=target; END IF;
 END IF;
 INSERT INTO maintenance.lifecycle_audit(actor_id,target_id,action,reason) VALUES(actor,target,op,reason);
END $$;
GRANT CREATE ON SCHEMA public,maintenance TO azurapc_lifecycle_owner;
ALTER FUNCTION maintenance.guard_session_account() OWNER TO azurapc_lifecycle_owner;
ALTER FUNCTION public.protected_account(text,text,text,text,text) OWNER TO azurapc_lifecycle_owner;
REVOKE CREATE ON SCHEMA public,maintenance FROM azurapc_lifecycle_owner;
REVOKE ALL ON FUNCTION public.protected_account(text,text,text,text,text) FROM PUBLIC,azurapc_runtime;
GRANT EXECUTE ON FUNCTION public.protected_account(text,text,text,text,text) TO azurapc_lifecycle_executor;
