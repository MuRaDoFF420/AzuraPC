-- Proposed additive capability. Apply only after separate persistent approval.
-- No LOGIN/password here: provision a service-only login separately.
CREATE ROLE azurapc_review_service NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
CREATE ROLE azurapc_review_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
GRANT USAGE ON SCHEMA catalog TO azurapc_review_service;
GRANT USAGE ON SCHEMA catalog,public TO azurapc_review_owner;
GRANT SELECT ON public."user",public.session,catalog.candidate,catalog.canonical_component,catalog.review_event TO azurapc_review_owner;
-- Row locks require an UPDATE privilege, but these columns are never updated by the capability.
GRANT UPDATE(id) ON public."user",public.session TO azurapc_review_owner;
GRANT UPDATE(status) ON catalog.candidate TO azurapc_review_owner;
GRANT INSERT ON catalog.canonical_component,catalog.review_event TO azurapc_review_owner;
GRANT EXECUTE ON FUNCTION catalog.review_candidate(uuid,text,text,text) TO azurapc_review_owner;
GRANT EXECUTE ON FUNCTION catalog.valid_specs(catalog.category,jsonb) TO azurapc_review_owner;

CREATE FUNCTION catalog.owner_review_read(p_actor text, p_session text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public."user" u JOIN public.session s ON s.user_id=u.id
   WHERE u.id=p_actor AND u.role='admin' AND s.id=p_session AND s.expires_at>clock_timestamp()) THEN
   RAISE EXCEPTION 'Current Admin session required' USING ERRCODE='42501';
 END IF;
 RETURN jsonb_build_object('candidates',COALESCE((SELECT jsonb_agg(to_jsonb(c) || jsonb_build_object(
   'history',COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at) FROM catalog.review_event e WHERE e.candidate_id=c.id),'[]'::jsonb),
   'identityConflict',EXISTS(SELECT 1 FROM catalog.canonical_component k WHERE lower(btrim(k.manufacturer))=lower(btrim(c.manufacturer)) AND
     ((k.category=c.category AND lower(btrim(k.model))=lower(btrim(c.model))) OR (c.part_number IS NOT NULL AND lower(btrim(k.part_number))=lower(btrim(c.part_number)))))
   ) ORDER BY c.category,c.manufacturer,c.created_at) FROM (SELECT * FROM catalog.candidate ORDER BY (status='pending_review') DESC,created_at DESC LIMIT 200) c),'[]'::jsonb));
END $$;

CREATE FUNCTION catalog.owner_review_decide(p_actor text,p_session text,p_candidate uuid,p_decision text,p_attestation jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actual_name text; evidence text; audit text;
BEGIN
 PERFORM pg_advisory_xact_lock(3001002);
 SELECT u.name INTO actual_name FROM public."user" u JOIN public.session s ON s.user_id=u.id
   WHERE u.id=p_actor AND u.role='admin' AND s.id=p_session AND s.expires_at>clock_timestamp() FOR SHARE OF u,s;
 IF actual_name IS NULL THEN RAISE EXCEPTION 'Current Admin required' USING ERRCODE='42501'; END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('verified','rejected') OR p_attestation IS NULL OR
   p_attestation->>'manualOfficialEvidenceReviewed' IS DISTINCT FROM 'true' OR
   p_attestation->>'identityAndSpecificationsConfirmed' IS DISTINCT FROM 'true' OR
   p_attestation->>'confirmation' IS DISTINCT FROM ('OWNER REVIEW ' || p_candidate::text || ' ' || p_decision) OR
   COALESCE(length(btrim(p_attestation->>'reason')),0) NOT BETWEEN 20 AND 1000 OR
   COALESCE(length(btrim(p_attestation->>'rightsAssessment')),0) NOT BETWEEN 20 AND 1000 OR
   COALESCE(length(btrim(p_attestation->>'observationDateExplanation')),0) NOT BETWEEN 20 AND 1000 OR
   (p_attestation - ARRAY['manualOfficialEvidenceReviewed','identityAndSpecificationsConfirmed','confirmation','reason','rightsAssessment','observationDateExplanation']) <> '{}'::jsonb
 THEN RAISE EXCEPTION 'Explicit bounded attestation required' USING ERRCODE='23514'; END IF;
 SELECT provenance INTO STRICT evidence FROM catalog.candidate WHERE id=p_candidate;
 audit := (p_attestation || jsonb_build_object('policy','owner-review-web-v1','reviewType','Owner Review',
   'independentThirdParty',false,'ownerUserId',p_actor,'ownerName',actual_name,'reviewedAt',clock_timestamp(),
   'originalProvenance',evidence))::text;
 RETURN catalog.review_candidate(p_candidate,p_decision,'Owner Review: ' || actual_name,audit);
END $$;
REVOKE ALL ON FUNCTION catalog.owner_review_read(text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.owner_review_decide(text,text,uuid,text,jsonb) FROM PUBLIC;
GRANT CREATE ON SCHEMA catalog TO azurapc_review_owner;
ALTER FUNCTION catalog.owner_review_read(text,text) OWNER TO azurapc_review_owner;
ALTER FUNCTION catalog.owner_review_decide(text,text,uuid,text,jsonb) OWNER TO azurapc_review_owner;
REVOKE CREATE ON SCHEMA catalog FROM azurapc_review_owner;
GRANT EXECUTE ON FUNCTION catalog.owner_review_read(text,text) TO azurapc_review_service;
GRANT EXECUTE ON FUNCTION catalog.owner_review_decide(text,text,uuid,text,jsonb) TO azurapc_review_service;
