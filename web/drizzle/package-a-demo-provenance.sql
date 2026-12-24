-- Package A demonstration-commercial-provenance policy.
-- Persistent execution requires a separately approved checksum and protected runner.
-- This is additive: existing commercial listings retain the server-owned 'commercial' value.
ALTER TABLE catalog.store_product ADD COLUMN commercial_provenance text NOT NULL DEFAULT 'commercial';
ALTER TABLE catalog.store_product ADD CONSTRAINT store_commercial_provenance CHECK (commercial_provenance IN ('commercial','demonstration'));

GRANT UPDATE(commercial_provenance,version) ON catalog.store_product TO azurapc_publication_owner;

CREATE OR REPLACE VIEW catalog.published_products AS
 SELECT p.id,p.canonical_id,p.price_qepik,p.stock_quantity,p.availability,p.image_key,c.category,c.manufacturer,c.model,c.specifications,p.visual_state,p.commercial_provenance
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
 p.publication_status AS "publicationStatus",p.image_key AS "imageKey",p.visual_state AS "visualState",p.commercial_provenance AS "commercialProvenance",c.manufacturer,c.model,c.specifications,c.status::text AS "canonicalStatus"
 FROM catalog.store_product p JOIN catalog.canonical_component c ON c.id=p.canonical_id
 WHERE p_id IS NULL OR p.id=p_id ORDER BY p.created_at DESC,p.id LIMIT 20 OFFSET greatest(0,least(coalesce(p_offset,0),100000))) t
$$;

CREATE FUNCTION catalog.mark_product_demonstration(p_id uuid,p_version bigint,p_actor text,p_session text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE previous catalog.store_product; saved catalog.store_product; canonical uuid; state catalog.review_status;
BEGIN
 IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public."user" u JOIN public.session s ON s.user_id=u.id WHERE u.id=p_actor AND u.role='admin' AND s.id=p_session AND s.expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'Administrator session required' USING ERRCODE='42501'; END IF;
 SELECT canonical_id INTO canonical FROM catalog.store_product WHERE id=p_id;
 SELECT c.status INTO state FROM catalog.canonical_component c WHERE c.id=canonical FOR UPDATE;
 SELECT * INTO previous FROM catalog.store_product WHERE id=p_id FOR UPDATE;
 IF previous.id IS NULL THEN RAISE EXCEPTION 'Product missing' USING ERRCODE='23514'; END IF;
 IF previous.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Stale version' USING ERRCODE='40001'; END IF;
 IF state IS DISTINCT FROM 'verified'::catalog.review_status OR previous.publication_status<>'draft' OR previous.commercial_provenance<>'commercial' THEN RAISE EXCEPTION 'Demonstration transition unavailable' USING ERRCODE='23514'; END IF;
 UPDATE catalog.store_product SET commercial_provenance='demonstration',version=version+1 WHERE id=p_id RETURNING * INTO saved;
 INSERT INTO catalog.store_product_audit(product_id,mutation,actor_id,before_values,after_values,reason)
 VALUES(p_id,'update',p_actor,jsonb_build_object('commercialProvenance',previous.commercial_provenance,'version',previous.version::text),jsonb_build_object('action','demonstration_provenance','commercialProvenance',saved.commercial_provenance,'version',saved.version::text),p_reason);
 RETURN jsonb_build_object('id',saved.id,'version',saved.version::text,'commercialProvenance',saved.commercial_provenance);
END $$;

GRANT CREATE ON SCHEMA catalog TO azurapc_publication_owner;
ALTER FUNCTION catalog.read_publication_products(uuid,integer) OWNER TO azurapc_publication_owner;
ALTER FUNCTION catalog.mark_product_demonstration(uuid,bigint,text,text,text) OWNER TO azurapc_publication_owner;
REVOKE CREATE ON SCHEMA catalog FROM azurapc_publication_owner;
REVOKE ALL ON FUNCTION catalog.mark_product_demonstration(uuid,bigint,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION catalog.mark_product_demonstration(uuid,bigint,text,text,text) TO azurapc_runtime;
