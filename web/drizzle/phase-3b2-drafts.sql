-- PENDING PERSISTENT APPROVAL. Execute atomically as maintenance only.
CREATE ROLE azurapc_draft_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
ALTER TABLE catalog.store_product ADD COLUMN version bigint NOT NULL DEFAULT 1 CHECK(version > 0);
CREATE TABLE catalog.store_product_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES catalog.store_product(id),
 mutation text NOT NULL CHECK(mutation IN ('create','update')), actor_id text NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(), before_values jsonb, after_values jsonb NOT NULL,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 10 AND 1000)
);
CREATE TRIGGER immutable_product_audit BEFORE UPDATE OR DELETE ON catalog.store_product_audit
 FOR EACH ROW EXECUTE FUNCTION catalog.immutable_review();
REVOKE ALL ON catalog.store_product_audit FROM PUBLIC, azurapc_runtime;
GRANT USAGE ON SCHEMA catalog TO azurapc_draft_owner;
GRANT SELECT ON catalog.canonical_component, catalog.store_product TO azurapc_draft_owner;
-- PostgreSQL row-locking needs UPDATE on at least one column. No identity/spec/status rights.
GRANT UPDATE(updated_at) ON catalog.canonical_component TO azurapc_draft_owner;
GRANT INSERT(canonical_id,price_qepik,stock_quantity,availability) ON catalog.store_product TO azurapc_draft_owner;
GRANT UPDATE(price_qepik,stock_quantity,availability,version) ON catalog.store_product TO azurapc_draft_owner;
GRANT INSERT(product_id,mutation,actor_id,before_values,after_values,reason) ON catalog.store_product_audit TO azurapc_draft_owner;

CREATE FUNCTION catalog.save_draft(p_id uuid, p_canonical uuid, p_version bigint, p_price integer, p_stock integer, p_availability text, p_actor text, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE previous catalog.store_product; saved catalog.store_product; canonical uuid; state catalog.review_status;
BEGIN
 IF p_price IS NULL OR p_price<0 OR p_stock IS NULL OR p_stock<0 OR p_availability IS NULL OR p_availability NOT IN ('available','unavailable','on_request')
 OR (p_availability='available' AND p_stock=0) OR p_actor IS NULL OR length(btrim(p_actor)) NOT BETWEEN 1 AND 200
 OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 1000 THEN
 RAISE EXCEPTION 'Invalid commercial fields' USING ERRCODE='23514'; END IF;
 IF p_id IS NULL THEN
   IF p_canonical IS NULL OR p_version IS NOT NULL THEN RAISE EXCEPTION 'Invalid creation' USING ERRCODE='23514'; END IF;
   canonical:=p_canonical;
 ELSE
   IF p_canonical IS NOT NULL OR p_version IS NULL THEN RAISE EXCEPTION 'Invalid update' USING ERRCODE='23514'; END IF;
   SELECT canonical_id INTO canonical FROM catalog.store_product WHERE id=p_id;
 END IF;
 -- Same canonical-first order as revocation; product lock follows.
 SELECT status INTO state FROM catalog.canonical_component WHERE id=canonical FOR UPDATE;
 IF state IS DISTINCT FROM 'verified'::catalog.review_status THEN RAISE EXCEPTION 'Canonical unavailable' USING ERRCODE='23514'; END IF;
 IF p_id IS NULL THEN
   INSERT INTO catalog.store_product(canonical_id,price_qepik,stock_quantity,availability)
    VALUES(canonical,p_price,p_stock,p_availability) RETURNING * INTO saved;
   -- Fail closed even if maintenance later changes defaults or adds a trigger.
   -- Raising here rolls back the insert and prevents an audit/success response.
   IF saved.publication_status IS DISTINCT FROM 'draft' OR saved.image_key IS NOT NULL THEN
     RAISE EXCEPTION 'Draft creation invariant violated' USING ERRCODE='23514';
   END IF;
 ELSE
   SELECT * INTO previous FROM catalog.store_product WHERE id=p_id FOR UPDATE;
   IF previous.publication_status IS DISTINCT FROM 'draft' THEN RAISE EXCEPTION 'Draft required' USING ERRCODE='23514'; END IF;
   IF previous.version<>p_version THEN RAISE EXCEPTION 'Stale version' USING ERRCODE='40001'; END IF;
   UPDATE catalog.store_product SET price_qepik=p_price,stock_quantity=p_stock,availability=p_availability,version=version+1 WHERE id=p_id RETURNING * INTO saved;
 END IF;
 INSERT INTO catalog.store_product_audit(product_id,mutation,actor_id,before_values,after_values,reason)
 VALUES(saved.id,CASE WHEN p_id IS NULL THEN 'create' ELSE 'update' END,p_actor,
 CASE WHEN p_id IS NULL THEN NULL ELSE jsonb_build_object('priceQepik',previous.price_qepik,'stockQuantity',previous.stock_quantity,'availability',previous.availability,'version',previous.version::text) END,
 jsonb_build_object('priceQepik',saved.price_qepik,'stockQuantity',saved.stock_quantity,'availability',saved.availability,'version',saved.version::text),p_reason);
 RETURN jsonb_build_object('id',saved.id,'version',saved.version::text);
END $$;

CREATE FUNCTION catalog.read_drafts(p_id uuid, p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(t),'[]'::jsonb) FROM (
 SELECT p.id,p.canonical_id AS "canonicalId",p.price_qepik AS "priceQepik",p.stock_quantity AS "stockQuantity",p.availability,p.version::text,
 c.manufacturer,c.model,c.specifications,c.status::text AS "canonicalStatus"
 FROM catalog.store_product p JOIN catalog.canonical_component c ON c.id=p.canonical_id
 WHERE p.publication_status='draft' AND (p_id IS NULL OR p.id=p_id)
 ORDER BY p.created_at DESC,p.id LIMIT 20 OFFSET greatest(0,least(coalesce(p_offset,0),100000))
 ) t
$$;
REVOKE ALL ON FUNCTION catalog.save_draft(uuid,uuid,bigint,integer,integer,text,text,text),catalog.read_drafts(uuid,integer) FROM PUBLIC;
-- Ownership transfer requires CREATE temporarily, removed before transaction commit.
GRANT CREATE ON SCHEMA catalog TO azurapc_draft_owner;
ALTER FUNCTION catalog.save_draft(uuid,uuid,bigint,integer,integer,text,text,text) OWNER TO azurapc_draft_owner;
ALTER FUNCTION catalog.read_drafts(uuid,integer) OWNER TO azurapc_draft_owner;
REVOKE CREATE ON SCHEMA catalog FROM azurapc_draft_owner;
GRANT EXECUTE ON FUNCTION catalog.save_draft(uuid,uuid,bigint,integer,integer,text,text,text),catalog.read_drafts(uuid,integer) TO azurapc_runtime;
