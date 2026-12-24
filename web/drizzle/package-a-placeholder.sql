-- Package A placeholder visual policy. Persistent execution requires its own
-- checksum approval and protected activation; it never weakens real-image checks.
-- Materialize the initial state with PG16 DDL, not an UPDATE: guard_product
-- stamps updated_at on every row update. Installation must not edit any listing.
ALTER TABLE catalog.store_product ADD COLUMN visual_state text GENERATED ALWAYS AS
 (CASE WHEN image_key IS NULL THEN 'unavailable'::text ELSE 'product_image'::text END) STORED;
ALTER TABLE catalog.store_product ALTER COLUMN visual_state DROP EXPRESSION;
ALTER TABLE catalog.store_product ALTER COLUMN visual_state SET DEFAULT 'unavailable';
ALTER TABLE catalog.store_product ALTER COLUMN visual_state SET NOT NULL;
ALTER TABLE catalog.store_product ADD CONSTRAINT store_visual_state CHECK (
  visual_state IN ('unavailable','placeholder','product_image')
  AND ((visual_state='product_image' AND image_key IS NOT NULL) OR (visual_state IN ('unavailable','placeholder') AND image_key IS NULL))
);

GRANT UPDATE(visual_state,version) ON catalog.store_product TO azurapc_publication_owner,azurapc_media_owner;

CREATE OR REPLACE VIEW catalog.published_products AS
 SELECT p.id,p.canonical_id,p.price_qepik,p.stock_quantity,p.availability,p.image_key,c.category,c.manufacturer,c.model,c.specifications,p.visual_state
 FROM catalog.store_product p JOIN catalog.canonical_component c ON c.id=p.canonical_id
 WHERE p.publication_status='published' AND c.status='verified';

CREATE OR REPLACE VIEW catalog.eligible_products AS
 SELECT p.* FROM catalog.published_products p
 LEFT JOIN catalog.product_image_object i ON i.key=p.image_key AND i.product_id=p.id
 WHERE (p.visual_state='placeholder' OR (p.visual_state='product_image' AND i.state='attached'))
 AND p.price_qepik>=0 AND p.stock_quantity>=0
 AND p.availability IN ('available','unavailable','on_request') AND (p.availability<>'available' OR p.stock_quantity>0);
REVOKE ALL ON catalog.eligible_products FROM PUBLIC;
GRANT SELECT ON catalog.eligible_products TO azurapc_runtime;

CREATE OR REPLACE FUNCTION catalog.read_publication_products(p_id uuid,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(t),'[]'::jsonb) FROM (
 SELECT p.id,p.canonical_id AS "canonicalId",p.price_qepik AS "priceQepik",p.stock_quantity AS "stockQuantity",p.availability,p.version::text,
 p.publication_status AS "publicationStatus",p.image_key AS "imageKey",p.visual_state AS "visualState",c.manufacturer,c.model,c.specifications,c.status::text AS "canonicalStatus"
 FROM catalog.store_product p JOIN catalog.canonical_component c ON c.id=p.canonical_id
 WHERE p_id IS NULL OR p.id=p_id ORDER BY p.created_at DESC,p.id LIMIT 20 OFFSET greatest(0,least(coalesce(p_offset,0),100000))) t
$$;

CREATE OR REPLACE FUNCTION catalog.read_product_image(p_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('key',image_key,'version',version::text,'visualState',visual_state)
 FROM catalog.store_product WHERE id=p_id AND publication_status IN ('draft','published')
$$;

CREATE OR REPLACE FUNCTION catalog.prepare_product_image(p_id uuid,p_version bigint,p_key text,p_actor text,p_session text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public."user" u JOIN public.session s ON s.user_id=u.id WHERE u.id=p_actor AND u.role='admin' AND s.id=p_session AND s.expires_at>clock_timestamp()) THEN
  RAISE EXCEPTION 'Administrator session required' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM catalog.store_product p JOIN catalog.canonical_component c ON c.id=p.canonical_id
   WHERE p.id=p_id AND c.status='verified' AND p.version=p_version
   AND (p.publication_status='draft' OR (p.publication_status='published' AND p.visual_state='placeholder'))) THEN
  RAISE EXCEPTION 'Draft or published placeholder version unavailable' USING ERRCODE='40001'; END IF;
 INSERT INTO catalog.product_image_object(key,product_id,actor_id,expected_version) VALUES(p_key,p_id,p_actor,p_version);
END $$;

CREATE OR REPLACE FUNCTION catalog.attach_product_image(p_id uuid,p_version bigint,p_key text,p_actor text,p_session text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE previous catalog.store_product; saved catalog.store_product; object catalog.product_image_object; canonical uuid; status catalog.review_status;
BEGIN
 IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public."user" u JOIN public.session s ON s.user_id=u.id WHERE u.id=p_actor AND u.role='admin' AND s.id=p_session AND s.expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'Administrator session required' USING ERRCODE='42501'; END IF;
 SELECT canonical_id INTO canonical FROM catalog.store_product WHERE id=p_id;
 SELECT c.status INTO status FROM catalog.canonical_component c WHERE id=canonical FOR UPDATE;
 IF status IS DISTINCT FROM 'verified'::catalog.review_status THEN RAISE EXCEPTION 'Canonical unavailable' USING ERRCODE='23514'; END IF;
 SELECT * INTO previous FROM catalog.store_product WHERE id=p_id FOR UPDATE;
 IF previous.publication_status<>'draft' AND NOT (previous.publication_status='published' AND previous.visual_state='placeholder') THEN RAISE EXCEPTION 'Draft or published placeholder required' USING ERRCODE='23514'; END IF;
 SELECT * INTO object FROM catalog.product_image_object WHERE key=p_key FOR UPDATE;
 IF object.product_id IS DISTINCT FROM p_id OR object.actor_id IS DISTINCT FROM p_actor OR object.expected_version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Invalid object' USING ERRCODE='23514'; END IF;
 IF object.state='attached' AND previous.image_key=p_key AND previous.visual_state='product_image' THEN RETURN jsonb_build_object('id',p_id,'version',previous.version::text); END IF;
 IF previous.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Stale version' USING ERRCODE='40001'; END IF;
 IF object.state<>'pending' OR object.created_at<clock_timestamp()-interval '15 minutes' THEN RAISE EXCEPTION 'Expired object' USING ERRCODE='23514'; END IF;
 UPDATE catalog.store_product SET image_key=p_key,visual_state='product_image',version=version+1 WHERE id=p_id RETURNING * INTO saved;
 UPDATE catalog.product_image_object SET state='attached',changed_at=clock_timestamp() WHERE key=p_key;
 UPDATE catalog.product_image_object SET state='retired',changed_at=clock_timestamp() WHERE key=previous.image_key AND state='attached';
 INSERT INTO catalog.store_product_audit(product_id,mutation,actor_id,before_values,after_values,reason)
 VALUES(p_id,'update',p_actor,jsonb_build_object('imageKey',previous.image_key,'visualState',previous.visual_state,'version',previous.version::text),jsonb_build_object('imageKey',saved.image_key,'visualState',saved.visual_state,'version',saved.version::text),p_reason);
 RETURN jsonb_build_object('id',p_id,'version',saved.version::text);
END $$;

CREATE FUNCTION catalog.approve_product_placeholder(p_id uuid,p_version bigint,p_actor text,p_session text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE previous catalog.store_product; saved catalog.store_product; state catalog.review_status;
BEGIN
 IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public."user" u JOIN public.session s ON s.user_id=u.id WHERE u.id=p_actor AND u.role='admin' AND s.id=p_session AND s.expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'Administrator session required' USING ERRCODE='42501'; END IF;
 SELECT c.status INTO state FROM catalog.store_product p JOIN catalog.canonical_component c ON c.id=p.canonical_id WHERE p.id=p_id FOR UPDATE;
 SELECT * INTO previous FROM catalog.store_product WHERE id=p_id FOR UPDATE;
 IF state IS DISTINCT FROM 'verified'::catalog.review_status OR previous.id IS NULL OR previous.publication_status<>'draft' OR previous.visual_state<>'unavailable' OR previous.image_key IS NOT NULL OR previous.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Placeholder transition unavailable' USING ERRCODE='23514'; END IF;
 UPDATE catalog.store_product SET visual_state='placeholder',version=version+1 WHERE id=p_id RETURNING * INTO saved;
 INSERT INTO catalog.store_product_audit(product_id,mutation,actor_id,before_values,after_values,reason)
 VALUES(p_id,'update',p_actor,jsonb_build_object('visualState',previous.visual_state,'version',previous.version::text),jsonb_build_object('visualState',saved.visual_state,'version',saved.version::text),p_reason);
 RETURN jsonb_build_object('id',p_id,'version',saved.version::text,'visualState',saved.visual_state);
END $$;

CREATE OR REPLACE FUNCTION catalog.set_product_publication(p_id uuid,p_version bigint,p_publish boolean,p_key text,p_actor text,p_session text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE previous catalog.store_product; saved catalog.store_product; canonical uuid; state catalog.review_status;
BEGIN
 IF p_publish IS NULL OR p_version IS NULL OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'Invalid input' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public."user" u JOIN public.session s ON s.user_id=u.id WHERE u.id=p_actor AND u.role='admin' AND s.id=p_session AND s.expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501'; END IF;
 SELECT canonical_id INTO canonical FROM catalog.store_product WHERE id=p_id;
 SELECT c.status INTO state FROM catalog.canonical_component c WHERE c.id=canonical FOR UPDATE;
 SELECT * INTO previous FROM catalog.store_product WHERE id=p_id FOR UPDATE;
 IF previous.id IS NULL THEN RAISE EXCEPTION 'Product missing' USING ERRCODE='P0002'; END IF;
 IF previous.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Stale version' USING ERRCODE='40001'; END IF;
 IF state IS DISTINCT FROM 'verified'::catalog.review_status OR previous.publication_status IS DISTINCT FROM (CASE WHEN p_publish THEN 'draft' ELSE 'published' END) THEN RAISE EXCEPTION 'Invalid transition' USING ERRCODE='23514'; END IF;
 IF p_publish THEN
  IF previous.price_qepik IS NULL OR previous.price_qepik<0 OR previous.stock_quantity<0 OR previous.availability NOT IN ('available','unavailable','on_request') OR (previous.availability='available' AND previous.stock_quantity=0) THEN RAISE EXCEPTION 'Invalid commercial values' USING ERRCODE='23514'; END IF;
  IF previous.visual_state='placeholder' AND previous.image_key IS NULL AND p_key IS NULL THEN NULL;
  ELSIF previous.visual_state='product_image' AND p_key IS NOT NULL AND previous.image_key IS NOT DISTINCT FROM p_key AND EXISTS(SELECT 1 FROM catalog.product_image_object i WHERE i.key=p_key AND i.product_id=p_id AND i.state='attached') THEN NULL;
  ELSE RAISE EXCEPTION 'Approved placeholder or attached image required' USING ERRCODE='23514'; END IF;
 END IF;
 UPDATE catalog.store_product SET publication_status=CASE WHEN p_publish THEN 'published' ELSE 'draft' END,version=version+1 WHERE id=p_id RETURNING * INTO saved;
 INSERT INTO catalog.store_product_audit(product_id,mutation,actor_id,before_values,after_values,reason)
 VALUES(p_id,'update',p_actor,jsonb_build_object('publicationStatus',previous.publication_status,'visualState',previous.visual_state,'version',previous.version::text),jsonb_build_object('action',CASE WHEN p_publish THEN 'publish' ELSE 'unpublish' END,'publicationStatus',saved.publication_status,'visualState',saved.visual_state,'version',saved.version::text),p_reason);
 RETURN jsonb_build_object('id',p_id,'version',saved.version::text,'publicationStatus',saved.publication_status);
END $$;

GRANT CREATE ON SCHEMA catalog TO azurapc_media_owner,azurapc_publication_owner;
ALTER FUNCTION catalog.prepare_product_image(uuid,bigint,text,text,text) OWNER TO azurapc_media_owner;
ALTER FUNCTION catalog.read_product_image(uuid) OWNER TO azurapc_media_owner;
ALTER FUNCTION catalog.attach_product_image(uuid,bigint,text,text,text,text) OWNER TO azurapc_media_owner;
ALTER FUNCTION catalog.read_publication_products(uuid,integer) OWNER TO azurapc_publication_owner;
ALTER FUNCTION catalog.set_product_publication(uuid,bigint,boolean,text,text,text,text) OWNER TO azurapc_publication_owner;
ALTER FUNCTION catalog.approve_product_placeholder(uuid,bigint,text,text,text) OWNER TO azurapc_publication_owner;
REVOKE CREATE ON SCHEMA catalog FROM azurapc_media_owner,azurapc_publication_owner;
REVOKE ALL ON FUNCTION catalog.approve_product_placeholder(uuid,bigint,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION catalog.approve_product_placeholder(uuid,bigint,text,text,text) TO azurapc_runtime;
