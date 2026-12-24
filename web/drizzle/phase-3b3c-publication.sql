-- Approved policy; persistent application requires separate checksum approval.
CREATE ROLE azurapc_publication_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA catalog,public TO azurapc_publication_owner;
GRANT SELECT ON catalog.store_product,catalog.canonical_component,catalog.product_image_object TO azurapc_publication_owner;
GRANT SELECT(id,role) ON public."user" TO azurapc_publication_owner;
GRANT SELECT(id,user_id,expires_at) ON public.session TO azurapc_publication_owner;
GRANT UPDATE(updated_at) ON catalog.canonical_component TO azurapc_publication_owner;
GRANT UPDATE(publication_status,version) ON catalog.store_product TO azurapc_publication_owner;
GRANT INSERT(product_id,mutation,actor_id,before_values,after_values,reason) ON catalog.store_product_audit TO azurapc_publication_owner;

CREATE VIEW catalog.eligible_products AS
 SELECT p.* FROM catalog.published_products p JOIN catalog.product_image_object i ON i.key=p.image_key AND i.product_id=p.id
 WHERE i.state='attached' AND p.price_qepik>=0 AND p.stock_quantity>=0
 AND p.availability IN ('available','unavailable','on_request') AND (p.availability<>'available' OR p.stock_quantity>0);
REVOKE ALL ON catalog.eligible_products FROM PUBLIC;
GRANT SELECT ON catalog.eligible_products TO azurapc_runtime;

CREATE FUNCTION catalog.read_publication_products(p_id uuid,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(t),'[]'::jsonb) FROM (
 SELECT p.id,p.canonical_id AS "canonicalId",p.price_qepik AS "priceQepik",p.stock_quantity AS "stockQuantity",p.availability,p.version::text,
 p.publication_status AS "publicationStatus",p.image_key AS "imageKey",c.manufacturer,c.model,c.specifications,c.status::text AS "canonicalStatus"
 FROM catalog.store_product p JOIN catalog.canonical_component c ON c.id=p.canonical_id
 WHERE p_id IS NULL OR p.id=p_id ORDER BY p.created_at DESC,p.id LIMIT 20 OFFSET greatest(0,least(coalesce(p_offset,0),100000))) t
$$;

CREATE FUNCTION catalog.set_product_publication(p_id uuid,p_version bigint,p_publish boolean,p_key text,p_actor text,p_session text,p_reason text) RETURNS jsonb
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
  -- p_key is the server-read/validated file key, never client-supplied. SQL proves association, not disk bytes.
  IF p_key IS NULL OR previous.image_key IS DISTINCT FROM p_key OR NOT EXISTS(SELECT 1 FROM catalog.product_image_object i WHERE i.key=p_key AND i.product_id=p_id AND i.state='attached') THEN RAISE EXCEPTION 'Attached image required' USING ERRCODE='23514'; END IF;
 END IF;
 UPDATE catalog.store_product SET publication_status=CASE WHEN p_publish THEN 'published' ELSE 'draft' END,version=version+1 WHERE id=p_id RETURNING * INTO saved;
 INSERT INTO catalog.store_product_audit(product_id,mutation,actor_id,before_values,after_values,reason)
 VALUES(p_id,'update',p_actor,jsonb_build_object('publicationStatus',previous.publication_status,'version',previous.version::text),jsonb_build_object('action',CASE WHEN p_publish THEN 'publish' ELSE 'unpublish' END,'publicationStatus',saved.publication_status,'version',saved.version::text),p_reason);
 RETURN jsonb_build_object('id',p_id,'version',saved.version::text,'publicationStatus',saved.publication_status);
END $$;
REVOKE ALL ON FUNCTION catalog.read_publication_products(uuid,integer),catalog.set_product_publication(uuid,bigint,boolean,text,text,text,text) FROM PUBLIC;
GRANT CREATE ON SCHEMA catalog TO azurapc_publication_owner;
ALTER FUNCTION catalog.read_publication_products(uuid,integer) OWNER TO azurapc_publication_owner;
ALTER FUNCTION catalog.set_product_publication(uuid,bigint,boolean,text,text,text,text) OWNER TO azurapc_publication_owner;
REVOKE CREATE ON SCHEMA catalog FROM azurapc_publication_owner;
GRANT EXECUTE ON FUNCTION catalog.read_publication_products(uuid,integer),catalog.set_product_publication(uuid,bigint,boolean,text,text,text,text) TO azurapc_runtime;
