-- Additive; owner approval required before persistent application.
-- Existing intake INSERT columns and maintenance review privileges are unchanged.
CREATE ROLE azurapc_intake_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
GRANT USAGE ON SCHEMA catalog TO azurapc_intake_reader;
GRANT SELECT(id,category,manufacturer,model,part_number,specifications,source_url,provenance,intake_method,status,created_at)
  ON catalog.candidate TO azurapc_intake_reader;
GRANT SELECT(candidate_id,status) ON catalog.canonical_component TO azurapc_intake_reader;
CREATE FUNCTION catalog.read_candidates(category_filter text, manufacturer_filter text, page_offset integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) FROM (
    SELECT id,category,manufacturer,model,part_number,specifications,source_url,provenance,intake_method,status,created_at,
      (SELECT cc.status FROM catalog.canonical_component cc WHERE cc.candidate_id=candidate.id) AS canonical_status
    FROM catalog.candidate
    WHERE (category_filter IS NULL OR category::text=category_filter)
      AND (manufacturer_filter IS NULL OR manufacturer=manufacturer_filter)
    ORDER BY created_at DESC,id LIMIT 20 OFFSET greatest(0,least(coalesce(page_offset,0),10000))
  ) c
$$;
ALTER FUNCTION catalog.read_candidates(text,text,integer) OWNER TO azurapc_intake_reader;
REVOKE ALL ON FUNCTION catalog.read_candidates(text,text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION catalog.read_candidates(text,text,integer) TO azurapc_runtime;

-- All inserts, including the old restricted intake, reject existing canonical
-- identities. Existing pending unique indexes serialize duplicate submissions;
-- canonical indexes remain the final gate against concurrent maintenance review.
CREATE ROLE azurapc_intake_guard NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
GRANT USAGE ON SCHEMA catalog TO azurapc_intake_guard;
GRANT SELECT(manufacturer,category,model,part_number) ON catalog.canonical_component TO azurapc_intake_guard;
CREATE FUNCTION catalog.guard_intake_identity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'Intake requires READ COMMITTED' USING ERRCODE='25001';
  END IF;
  PERFORM pg_advisory_xact_lock(3001002);
  IF EXISTS(SELECT 1 FROM catalog.canonical_component c
    WHERE lower(btrim(c.manufacturer))=lower(btrim(NEW.manufacturer))
      AND ((c.category=NEW.category AND lower(btrim(c.model))=lower(btrim(NEW.model)))
        OR (NEW.part_number IS NOT NULL AND lower(btrim(c.part_number))=lower(btrim(NEW.part_number))))) THEN
    RAISE EXCEPTION 'Canonical identity already exists; separate revision review required' USING ERRCODE='23505';
  END IF;
  RETURN NEW;
END $$;
ALTER FUNCTION catalog.guard_intake_identity() OWNER TO azurapc_intake_guard;
REVOKE ALL ON FUNCTION catalog.guard_intake_identity() FROM PUBLIC,azurapc_runtime;
CREATE TRIGGER guard_intake_identity BEFORE INSERT ON catalog.candidate FOR EACH ROW EXECUTE FUNCTION catalog.guard_intake_identity();

-- Serialize canonical INSERT before its row work with intake's volatile lookup.
-- A transaction waiting here takes a fresh READ COMMITTED snapshot in the
-- subsequent volatile trigger SELECT. No global identity table or write grant.
CREATE FUNCTION catalog.lock_catalog_identity() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'Catalog transitions require READ COMMITTED' USING ERRCODE='25001';
  END IF;
  PERFORM pg_advisory_xact_lock(3001002);
  RETURN NULL;
END $$;
ALTER FUNCTION catalog.lock_catalog_identity() OWNER TO azurapc_intake_guard;
REVOKE ALL ON FUNCTION catalog.lock_catalog_identity() FROM PUBLIC,azurapc_runtime;
CREATE TRIGGER lock_catalog_identity BEFORE INSERT ON catalog.canonical_component
  FOR EACH STATEMENT EXECUTE FUNCTION catalog.lock_catalog_identity();

-- Preserve the original function OID/owner/ACL and review semantics; acquire
-- the shared lock BEFORE candidate row locks to prevent lock-order inversion.
CREATE OR REPLACE FUNCTION catalog.review_candidate(candidate_uuid uuid, decision text, reviewer_name text, review_reason text) RETURNS uuid
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE c catalog.candidate; result uuid;
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'Review requires READ COMMITTED' USING ERRCODE='25001';
  END IF;
  PERFORM pg_advisory_xact_lock(3001002);
  IF decision IS NULL OR reviewer_name IS NULL OR review_reason IS NULL OR decision NOT IN ('verified','rejected') OR length(btrim(reviewer_name))=0 OR length(btrim(review_reason))<10 THEN RAISE EXCEPTION 'Human review attribution and reason required' USING ERRCODE='23514'; END IF;
  SELECT * INTO STRICT c FROM catalog.candidate WHERE id=candidate_uuid FOR UPDATE;
  IF c.status<>'pending_review' THEN RAISE EXCEPTION 'Already reviewed' USING ERRCODE='23514'; END IF;
  IF decision='verified' THEN
    IF c.source_url IS NULL THEN RAISE EXCEPTION 'Official source required for verification' USING ERRCODE='23514'; END IF;
    INSERT INTO catalog.canonical_component(candidate_id,category,manufacturer,model,part_number,specifications,source_url,provenance,verified_at,verified_by)
      VALUES(c.id,c.category,c.manufacturer,c.model,c.part_number,c.specifications,c.source_url,c.provenance,now(),reviewer_name) RETURNING id INTO result;
  END IF;
  UPDATE catalog.candidate SET status=decision::catalog.review_status WHERE id=c.id;
  INSERT INTO catalog.review_event(candidate_id,canonical_id,decision,reviewer,database_actor,reason) VALUES(c.id,result,decision::catalog.review_status,reviewer_name,current_user,review_reason);
  RETURN result;
END $$;
