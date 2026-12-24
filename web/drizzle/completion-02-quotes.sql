-- Forward only, after provenance and workspace B-E. Both registers start empty.
BEGIN;
SET LOCAL lock_timeout='5s';
CREATE TABLE maintenance.commercial_clearance (
 product_id uuid PRIMARY KEY REFERENCES catalog.store_product(id),
 listing_version bigint NOT NULL, price_qepik integer NOT NULL CHECK(price_qepik>0),
 stock_quantity integer NOT NULL CHECK(stock_quantity>0),
 evidence_id uuid NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE maintenance.retention_policy (
 id text PRIMARY KEY CHECK(length(btrim(id))>0), notice_version text NOT NULL,
 notice text NOT NULL, review_days integer NOT NULL CHECK(review_days>0)
);
CREATE TRIGGER immutable_retention BEFORE UPDATE OR DELETE ON maintenance.retention_policy
 FOR EACH ROW EXECUTE FUNCTION public.reject_evidence_change();
ALTER TABLE workspace.quote_request ADD COLUMN retention_policy_id text REFERENCES maintenance.retention_policy(id);
GRANT INSERT(retention_policy_id) ON workspace.quote_request TO azurapc_runtime;
CREATE VIEW workspace.quote_eligible AS
 SELECT p.id,p.canonical_id,p.price_qepik,p.stock_quantity,p.model,p.manufacturer,p.category,p.specifications,
        a.listing_version::text AS version,a.evidence_id
 FROM catalog.eligible_products p JOIN catalog.store_product s USING(id)
 JOIN maintenance.commercial_clearance a ON a.product_id=s.id AND a.listing_version=s.version
 WHERE p.commercial_provenance='commercial' AND p.availability='available'
   AND p.price_qepik=a.price_qepik AND p.stock_quantity=a.stock_quantity AND a.expires_at>clock_timestamp();
GRANT SELECT ON workspace.quote_eligible TO azurapc_runtime;
CREATE FUNCTION maintenance.check_offer_snapshot() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE item jsonb; p jsonb; quantity integer; total bigint:=0; ids uuid[]:='{}'; offer record;
BEGIN
 IF NOT EXISTS(SELECT FROM maintenance.retention_policy WHERE id=NEW.retention_policy_id
    AND notice_version=NEW.consent_version AND notice=NEW.consent_notice)
    OR jsonb_typeof(NEW.snapshot->'items') IS DISTINCT FROM 'array'
 THEN RAISE check_violation USING MESSAGE='Missing policy or items'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.snapshot->'items') ORDER BY value#>>'{product,id}' LOOP
   p:=item->'product'; quantity:=(item->>'quantity')::integer;
   PERFORM 1 FROM catalog.store_product s JOIN catalog.canonical_component c ON c.id=s.canonical_id
     JOIN maintenance.commercial_clearance a ON a.product_id=s.id WHERE s.id=(p->>'id')::uuid FOR SHARE OF s,c,a;
   SELECT * INTO offer FROM workspace.quote_eligible WHERE id=(p->>'id')::uuid;
   IF NOT FOUND OR offer.id=ANY(ids) OR quantity IS NULL OR quantity NOT BETWEEN 1 AND offer.stock_quantity
      OR item->'quantity' IS DISTINCT FROM to_jsonb(quantity)
      OR (p @> jsonb_build_object('id',offer.id,'canonicalId',offer.canonical_id,'selectionType','offer',
       'commercialProvenance','commercial','price_qepik',offer.price_qepik,'stock_quantity',offer.stock_quantity,
       'availability','available','model',offer.model,'manufacturer',offer.manufacturer,'category',offer.category,
       'specifications',offer.specifications,'listingVersion',offer.version,'evidenceId',offer.evidence_id)) IS NOT TRUE
   THEN RAISE check_violation USING MESSAGE='Ineligible offer'; END IF;
   ids:=array_append(ids,offer.id); total:=total+quantity::bigint*offer.price_qepik;
 END LOOP;
 IF total<=0 OR (NEW.snapshot @> jsonb_build_object('subtotal',total,'total',total,'missing',0)) IS NOT TRUE
 THEN RAISE check_violation USING MESSAGE='Invalid total'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION maintenance.check_offer_snapshot() FROM PUBLIC;
CREATE TRIGGER commercial_only BEFORE INSERT ON workspace.quote_request
 FOR EACH ROW EXECUTE FUNCTION maintenance.check_offer_snapshot();
CREATE VIEW maintenance.retention_review AS
 SELECT q.id,q.owner_id,q.retention_policy_id,e.created_at AS closed_at,
  e.created_at+make_interval(days=>p.review_days) AS review_at
 FROM workspace.quote_request q LEFT JOIN maintenance.retention_policy p ON p.id=q.retention_policy_id
 LEFT JOIN LATERAL (SELECT status,created_at FROM workspace.quote_event WHERE quote_id=q.id ORDER BY seq DESC LIMIT 1) e
 ON e.status IN ('closed','cancelled');
REVOKE ALL ON maintenance.retention_review,maintenance.retention_policy,maintenance.commercial_clearance FROM PUBLIC,azurapc_runtime;
COMMIT;
