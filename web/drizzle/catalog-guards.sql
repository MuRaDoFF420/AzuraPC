-- Applied transactionally with 0001 by the guarded catalog migrator.
-- Kept separately from Drizzle-generated DDL; never run with runtime credentials.
CREATE FUNCTION catalog.valid_specs(cat catalog.category, specs jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE allowed jsonb; k text; v jsonb; kind text;
BEGIN
  allowed := CASE cat
    WHEN 'cpu' THEN '{"socket":"text","generation":"text","integratedGraphics":"boolean","basePowerW":"positive","maxPowerW":"positive","memoryTypes":"list","maxMemoryGb":"positive"}'::jsonb
    WHEN 'gpu' THEN '{"chipset":"text","lengthMm":"positive","heightMm":"positive","thicknessMm":"positive","slotWidth":"positive","memoryGb":"positive","boardPowerW":"positive","recommendedPsuW":"positive","pcie6PinCount":"count","pcie8PinCount":"count","power12VhpwrCount":"count","power12V2x6Count":"count"}'::jsonb
    WHEN 'motherboard' THEN '{"socket":"text","chipset":"text","formFactor":"text","memoryType":"text","memorySlots":"count","maxMemoryGb":"positive","maxMemoryMtS":"positive","pcieSlots":"list","m2Slots":"list","sataPorts":"count","biosSupportReference":"text"}'::jsonb
    WHEN 'ram' THEN '{"generation":"text","capacityGb":"positive","moduleCapacityGb":"positive","moduleCount":"positiveInteger","speedMtS":"positive","heightMm":"positive","formFactor":"text","ecc":"boolean","registered":"boolean","voltageV":"positive","profiles":"list"}'::jsonb
    WHEN 'storage' THEN '{"interface":"text","protocol":"text","formFactor":"text","capacityGb":"positive","lengthMm":"positive","widthMm":"positive","thicknessMm":"positive","keying":"text"}'::jsonb
    WHEN 'psu' THEN '{"wattageW":"positive","formFactor":"text","lengthMm":"positive","atx24PinCount":"count","eps8PinCount":"count","pcie6PinCount":"count","pcie8PinCount":"count","power12VhpwrCount":"count","power12V2x6Count":"count","sataPowerCount":"count"}'::jsonb
    WHEN 'case' THEN '{"motherboardFormFactors":"list","maxGpuLengthMm":"positive","maxCoolerHeightMm":"positive","psuFormFactors":"list","maxPsuLengthMm":"positive","radiatorMounts":"list","storageMounts":"list"}'::jsonb
    WHEN 'cooling' THEN '{"type":"text","supportedSockets":"list","heightMm":"positive","widthMm":"positive","depthMm":"positive","radiatorLengthMm":"positive","radiatorWidthMm":"positive","radiatorThicknessMm":"positive","fanThicknessMm":"positive","radiatorMountSizeMm":"positive"}'::jsonb
    WHEN 'accessory' THEN '{"subtype":"text","interfaces":"list","supportedFormFactors":"list","requiredHeaders":"list","lengthMm":"positive","widthMm":"positive","heightMm":"positive","powerW":"positive","constraints":"list"}'::jsonb
  END;
  IF specs IS NULL OR jsonb_typeof(specs) <> 'object' OR octet_length(specs::text)>32768 THEN RETURN false; END IF;
  FOR k,v IN SELECT * FROM jsonb_each(specs) LOOP
    kind := allowed->>k;
    IF kind IS NULL THEN RETURN false; END IF;
    IF v='null'::jsonb THEN CONTINUE; END IF;
    IF kind='text' THEN
      IF jsonb_typeof(v)<>'string' OR length(btrim(v#>>'{}')) NOT BETWEEN 1 AND 200 THEN RETURN false; END IF;
    ELSIF kind='boolean' THEN
      IF jsonb_typeof(v)<>'boolean' THEN RETURN false; END IF;
    ELSIF kind='list' THEN
      IF jsonb_typeof(v)<>'array' THEN RETURN false; END IF;
      IF jsonb_array_length(v)>64 OR EXISTS(SELECT 1 FROM jsonb_array_elements(v) e WHERE jsonb_typeof(e)<>'string' OR length(btrim(e#>>'{}')) NOT BETWEEN 1 AND 200) THEN RETURN false; END IF;
      IF (SELECT count(*)<>count(DISTINCT e) FROM jsonb_array_elements(v) e) THEN RETURN false; END IF;
    ELSE
      IF jsonb_typeof(v)<>'number' THEN RETURN false; END IF;
      IF kind='count' THEN
        IF v::text::numeric<0 OR v::text::numeric>1000 OR trunc(v::text::numeric)<>v::text::numeric THEN RETURN false; END IF;
      ELSE
        IF v::text::numeric<=0 OR v::text::numeric>1000000 THEN RETURN false; END IF;
        IF kind='positiveInteger' AND trunc(v::text::numeric)<>v::text::numeric THEN RETURN false; END IF;
      END IF;
    END IF;
  END LOOP;
  RETURN true;
END $$;

ALTER TABLE catalog.candidate ADD CONSTRAINT candidate_specs CHECK(catalog.valid_specs(category,specifications)),
  ADD CONSTRAINT candidate_identity CHECK(length(btrim(manufacturer)) BETWEEN 1 AND 200 AND length(btrim(model)) BETWEEN 1 AND 200 AND (part_number IS NULL OR length(btrim(part_number)) BETWEEN 1 AND 200)),
  ADD CONSTRAINT candidate_provenance CHECK(length(btrim(provenance)) BETWEEN 10 AND 4000 AND length(btrim(submitted_by))>0),
  ADD CONSTRAINT candidate_source CHECK(source_url IS NULL OR (source_url ~ '^https://[^/@[:space:]]+(/[^[:space:]]*)?$' AND length(source_url)<=2000)),
  ADD CONSTRAINT candidate_method CHECK(intake_method IN ('manual','manufacturer_discovery') AND (intake_method<>'manufacturer_discovery' OR source_url IS NOT NULL));
CREATE UNIQUE INDEX candidate_pending_model ON catalog.candidate(lower(btrim(manufacturer)),category,lower(btrim(model))) WHERE status='pending_review';
CREATE UNIQUE INDEX candidate_pending_part ON catalog.candidate(lower(btrim(manufacturer)),lower(btrim(part_number))) WHERE status='pending_review' AND part_number IS NOT NULL;
ALTER TABLE catalog.canonical_component ADD CONSTRAINT canonical_specs CHECK(catalog.valid_specs(category,specifications)),
  ADD CONSTRAINT canonical_status CHECK(status IN ('verified','revoked'));
ALTER TABLE catalog.store_product ADD CONSTRAINT store_states CHECK(availability IN ('available','unavailable','on_request') AND publication_status IN ('draft','published','archived')),
  ADD CONSTRAINT store_price CHECK(publication_status<>'published' OR price_qepik IS NOT NULL),
  ADD CONSTRAINT store_image CHECK(image_key IS NULL OR image_key ~ '^products/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|avif)$');

CREATE FUNCTION catalog.guard_candidate() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF TG_OP='INSERT' AND NEW.status<>'pending_review' THEN RAISE EXCEPTION 'Intake must await review' USING ERRCODE='23514'; END IF;
  IF TG_OP='UPDATE' AND (to_jsonb(NEW)-'status'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'updated_at') THEN
    RAISE EXCEPTION 'Evidence is immutable; submit a new candidate' USING ERRCODE='23514';
  END IF;
  NEW.updated_at := now(); RETURN NEW;
END $$;
CREATE TRIGGER guard_candidate BEFORE INSERT OR UPDATE ON catalog.candidate FOR EACH ROW EXECUTE FUNCTION catalog.guard_candidate();

CREATE FUNCTION catalog.guard_canonical() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF TG_OP='UPDATE' THEN
    IF (to_jsonb(NEW)-'status'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'updated_at') THEN
      RAISE EXCEPTION 'Canonical identity is immutable; corrections require a new reviewed workflow' USING ERRCODE='23514';
    END IF;
    IF OLD.status='revoked' OR NEW.status<>'revoked' THEN RAISE EXCEPTION 'Invalid canonical transition' USING ERRCODE='23514'; END IF;
    UPDATE catalog.store_product SET publication_status='archived', updated_at=now() WHERE canonical_id=OLD.id;
  END IF;
  NEW.updated_at:=now(); RETURN NEW;
END $$;
CREATE TRIGGER guard_canonical BEFORE UPDATE ON catalog.canonical_component FOR EACH ROW EXECUTE FUNCTION catalog.guard_canonical();

CREATE FUNCTION catalog.guard_product() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE s catalog.review_status;
BEGIN
  -- Lock serializes publication with revocation; revoked records cannot gain new offers.
  SELECT status INTO s FROM catalog.canonical_component WHERE id=NEW.canonical_id FOR UPDATE;
  IF s IS NULL THEN RAISE EXCEPTION 'Canonical UUID missing' USING ERRCODE='23503'; END IF;
  IF s<>'verified' AND (TG_OP='INSERT' OR NEW.publication_status<>'archived') THEN RAISE EXCEPTION 'Verified canonical required' USING ERRCODE='23514'; END IF;
  IF TG_OP='UPDATE' AND NEW.canonical_id<>OLD.canonical_id THEN RAISE EXCEPTION 'Canonical link immutable' USING ERRCODE='23514'; END IF;
  NEW.updated_at:=now(); RETURN NEW;
END $$;
CREATE TRIGGER guard_product BEFORE INSERT OR UPDATE ON catalog.store_product FOR EACH ROW EXECUTE FUNCTION catalog.guard_product();

CREATE FUNCTION catalog.review_candidate(candidate_uuid uuid, decision text, reviewer_name text, review_reason text) RETURNS uuid
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE c catalog.candidate; result uuid;
BEGIN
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
CREATE VIEW catalog.verified_components AS SELECT id,category,manufacturer,model,part_number,specifications,source_url,verified_at FROM catalog.canonical_component WHERE status='verified';
CREATE FUNCTION catalog.revoke_component(component_uuid uuid, reviewer_name text, review_reason text) RETURNS void
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE candidate_uuid uuid;
BEGIN
  IF reviewer_name IS NULL OR review_reason IS NULL OR length(btrim(reviewer_name))=0 OR length(btrim(review_reason))<10 THEN RAISE EXCEPTION 'Review attribution required' USING ERRCODE='23514'; END IF;
  UPDATE catalog.canonical_component SET status='revoked' WHERE id=component_uuid AND status='verified' RETURNING candidate_id INTO candidate_uuid;
  IF candidate_uuid IS NULL THEN RAISE EXCEPTION 'Verified component required' USING ERRCODE='23514'; END IF;
  INSERT INTO catalog.review_event(candidate_id,canonical_id,decision,reviewer,database_actor,reason) VALUES(candidate_uuid,component_uuid,'revoked',reviewer_name,current_user,review_reason);
END $$;
CREATE FUNCTION catalog.immutable_review() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN RAISE EXCEPTION 'Review history is append-only' USING ERRCODE='23514'; END $$;
CREATE TRIGGER immutable_review BEFORE UPDATE OR DELETE ON catalog.review_event FOR EACH ROW EXECUTE FUNCTION catalog.immutable_review();
CREATE VIEW catalog.published_products AS SELECT p.id,p.canonical_id,p.price_qepik,p.stock_quantity,p.availability,p.image_key,c.category,c.manufacturer,c.model,c.specifications
  FROM catalog.store_product p JOIN catalog.canonical_component c ON c.id=p.canonical_id WHERE p.publication_status='published' AND c.status='verified';

REVOKE ALL ON SCHEMA catalog FROM PUBLIC, azurapc_runtime;
REVOKE ALL ON ALL TABLES IN SCHEMA catalog FROM PUBLIC, azurapc_runtime;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA catalog FROM PUBLIC, azurapc_runtime;
GRANT USAGE ON SCHEMA catalog TO azurapc_runtime;
GRANT SELECT ON catalog.verified_components, catalog.published_products TO azurapc_runtime;
GRANT INSERT(category,manufacturer,model,part_number,specifications,source_url,provenance,intake_method,submitted_by) ON catalog.candidate TO azurapc_runtime;
GRANT SELECT(id) ON catalog.candidate TO azurapc_runtime;
GRANT EXECUTE ON FUNCTION catalog.valid_specs(catalog.category,jsonb) TO azurapc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA catalog REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
