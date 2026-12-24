-- Disposable verification only until separate persistent owner approval.
CREATE ROLE azurapc_media_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
CREATE TABLE catalog.product_image_object (
 key text PRIMARY KEY CHECK(key ~ '^products/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$'),
 product_id uuid NOT NULL REFERENCES catalog.store_product(id), actor_id text NOT NULL,
 expected_version bigint NOT NULL CHECK(expected_version>0),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','attached','retired','deleting','deleted')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON catalog.product_image_object FROM PUBLIC,azurapc_runtime;
GRANT USAGE ON SCHEMA catalog,public TO azurapc_media_owner;
GRANT SELECT ON catalog.store_product,catalog.canonical_component,catalog.product_image_object TO azurapc_media_owner;
GRANT SELECT(id,role) ON public."user" TO azurapc_media_owner;
GRANT SELECT(id,user_id,expires_at) ON public.session TO azurapc_media_owner;
GRANT UPDATE(updated_at) ON catalog.canonical_component TO azurapc_media_owner;
GRANT UPDATE(image_key,version) ON catalog.store_product TO azurapc_media_owner;
GRANT INSERT(key,product_id,actor_id,expected_version),UPDATE(state,changed_at) ON catalog.product_image_object TO azurapc_media_owner;
GRANT INSERT(product_id,mutation,actor_id,before_values,after_values,reason) ON catalog.store_product_audit TO azurapc_media_owner;

CREATE FUNCTION catalog.prepare_product_image(p_id uuid,p_version bigint,p_key text,p_actor text,p_session text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public."user" u JOIN public.session s ON s.user_id=u.id WHERE u.id=p_actor AND u.role='admin' AND s.id=p_session AND s.expires_at>clock_timestamp()) THEN
 RAISE EXCEPTION 'Administrator session required' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM catalog.store_product p JOIN catalog.canonical_component c ON c.id=p.canonical_id WHERE p.id=p_id AND p.publication_status='draft' AND c.status='verified' AND p.version=p_version) THEN
 RAISE EXCEPTION 'Draft version unavailable' USING ERRCODE='40001'; END IF;
 INSERT INTO catalog.product_image_object(key,product_id,actor_id,expected_version) VALUES(p_key,p_id,p_actor,p_version);
END $$;

CREATE FUNCTION catalog.attach_product_image(p_id uuid,p_version bigint,p_key text,p_actor text,p_session text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE previous catalog.store_product; saved catalog.store_product; object catalog.product_image_object; canonical uuid; status catalog.review_status;
BEGIN
 IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public."user" u JOIN public.session s ON s.user_id=u.id WHERE u.id=p_actor AND u.role='admin' AND s.id=p_session AND s.expires_at>clock_timestamp()) THEN
 RAISE EXCEPTION 'Administrator session required' USING ERRCODE='42501'; END IF;
 SELECT canonical_id INTO canonical FROM catalog.store_product WHERE id=p_id;
 SELECT c.status INTO status FROM catalog.canonical_component c WHERE id=canonical FOR UPDATE;
 IF status IS DISTINCT FROM 'verified'::catalog.review_status THEN RAISE EXCEPTION 'Canonical unavailable' USING ERRCODE='23514'; END IF;
 SELECT * INTO previous FROM catalog.store_product WHERE id=p_id FOR UPDATE;
 IF previous.publication_status IS DISTINCT FROM 'draft' THEN RAISE EXCEPTION 'Draft required' USING ERRCODE='23514'; END IF;
 SELECT * INTO object FROM catalog.product_image_object WHERE key=p_key FOR UPDATE;
 IF object.product_id IS DISTINCT FROM p_id OR object.actor_id IS DISTINCT FROM p_actor OR object.expected_version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Invalid object' USING ERRCODE='23514'; END IF;
 -- Retry-safe only while this exact object is still current.
 IF object.state='attached' AND previous.image_key=p_key THEN RETURN jsonb_build_object('id',p_id,'version',previous.version::text); END IF;
 IF previous.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Stale version' USING ERRCODE='40001'; END IF;
 IF object.state<>'pending' OR object.created_at<clock_timestamp()-interval '15 minutes' THEN RAISE EXCEPTION 'Expired object' USING ERRCODE='23514'; END IF;
 UPDATE catalog.store_product SET image_key=p_key,version=version+1 WHERE id=p_id RETURNING * INTO saved;
 UPDATE catalog.product_image_object SET state='attached',changed_at=clock_timestamp() WHERE key=p_key;
 UPDATE catalog.product_image_object SET state='retired',changed_at=clock_timestamp() WHERE key=previous.image_key AND state='attached';
 INSERT INTO catalog.store_product_audit(product_id,mutation,actor_id,before_values,after_values,reason)
 VALUES(p_id,'update',p_actor,jsonb_build_object('imageKey',previous.image_key,'version',previous.version::text),jsonb_build_object('imageKey',saved.image_key,'version',saved.version::text),p_reason);
 RETURN jsonb_build_object('id',p_id,'version',saved.version::text);
END $$;

CREATE FUNCTION catalog.read_product_image(p_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('key',image_key,'version',version::text) FROM catalog.store_product WHERE id=p_id AND publication_status='draft'
$$;
REVOKE ALL ON FUNCTION catalog.prepare_product_image(uuid,bigint,text,text,text),catalog.attach_product_image(uuid,bigint,text,text,text,text),catalog.read_product_image(uuid) FROM PUBLIC;
GRANT CREATE ON SCHEMA catalog TO azurapc_media_owner;
ALTER FUNCTION catalog.prepare_product_image(uuid,bigint,text,text,text) OWNER TO azurapc_media_owner;
ALTER FUNCTION catalog.attach_product_image(uuid,bigint,text,text,text,text) OWNER TO azurapc_media_owner;
ALTER FUNCTION catalog.read_product_image(uuid) OWNER TO azurapc_media_owner;
REVOKE CREATE ON SCHEMA catalog FROM azurapc_media_owner;
GRANT EXECUTE ON FUNCTION catalog.prepare_product_image(uuid,bigint,text,text,text),catalog.attach_product_image(uuid,bigint,text,text,text,text),catalog.read_product_image(uuid) TO azurapc_runtime;
