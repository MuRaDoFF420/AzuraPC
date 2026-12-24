-- Forward-only Owner Review v2. No table/data rewrite; historical SQL is unchanged.
-- Apply only through separately approved backup/restore/preservation gates.
CREATE FUNCTION catalog.owner_review_read_v2(p_actor text,p_session text,p_candidate uuid,p_offset integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.session WHERE id=p_session AND user_id=p_actor AND expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'Current session required' USING ERRCODE='28000'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public."user" u JOIN public.session s ON s.user_id=u.id
   WHERE u.id=p_actor AND u.role='admin' AND s.id=p_session AND s.expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'Current Admin session required' USING ERRCODE='42501'; END IF;
 IF p_offset IS NULL OR p_offset<0 OR p_offset>1000000 THEN RAISE EXCEPTION 'Invalid offset' USING ERRCODE='23514'; END IF;
 SELECT jsonb_build_object(
   'counts',jsonb_build_object('pending_review',count(*) FILTER(WHERE status='pending_review'),
     'rejected',count(*) FILTER(WHERE status='rejected'),'verified',count(*) FILTER(WHERE status='verified')),
   'total',count(*),'offset',p_offset,'pageSize',50,
   'canDecide',EXISTS(SELECT 1 FROM public.session s WHERE s.id=p_session AND s.user_id=p_actor
     AND s.created_at<=clock_timestamp() AND s.created_at>clock_timestamp()-interval '15 minutes'))
   INTO result FROM catalog.candidate;
 RETURN result || jsonb_build_object('candidates',COALESCE((
   SELECT jsonb_agg(to_jsonb(c) || jsonb_build_object(
     'history',COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at,e.id) FROM catalog.review_event e WHERE e.candidate_id=c.id),'[]'::jsonb),
     'identityConflict',EXISTS(SELECT 1 FROM catalog.canonical_component k WHERE k.candidate_id<>c.id
       AND lower(btrim(k.manufacturer))=lower(btrim(c.manufacturer)) AND
       ((k.category=c.category AND lower(btrim(k.model))=lower(btrim(c.model)))
         OR (c.part_number IS NOT NULL AND lower(btrim(k.part_number))=lower(btrim(c.part_number)))))
   ) ORDER BY CASE c.status WHEN 'pending_review' THEN 0 WHEN 'rejected' THEN 1 WHEN 'verified' THEN 2 ELSE 3 END,c.created_at DESC,c.id DESC)
   FROM (SELECT * FROM catalog.candidate WHERE p_candidate IS NULL OR id=p_candidate
     ORDER BY CASE status WHEN 'pending_review' THEN 0 WHEN 'rejected' THEN 1 WHEN 'verified' THEN 2 ELSE 3 END,created_at DESC,id DESC
     LIMIT 50 OFFSET p_offset) c),'[]'::jsonb));
END $$;

CREATE FUNCTION catalog.owner_review_decide_v2(p_actor text,p_session text,p_candidate uuid,p_decision text,p_review jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
 DECLARE c catalog.candidate; actual_name text; original jsonb; captured jsonb; fact record; audit jsonb; reviewed_at timestamptz;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'Read committed required' USING ERRCODE='25001'; END IF;
 PERFORM pg_advisory_xact_lock(3001002);
 IF NOT EXISTS(SELECT 1 FROM public.session WHERE id=p_session AND user_id=p_actor AND expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'Current session required' USING ERRCODE='28000'; END IF;
 SELECT u.name INTO actual_name FROM public."user" u JOIN public.session s ON s.user_id=u.id
   WHERE u.id=p_actor AND u.role='admin' AND s.id=p_session AND s.expires_at>clock_timestamp()
     AND s.created_at<=clock_timestamp() AND s.created_at>clock_timestamp()-interval '15 minutes' FOR SHARE OF u,s;
 IF actual_name IS NULL THEN RAISE EXCEPTION 'Recent owner login required' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT c FROM catalog.candidate WHERE id=p_candidate FOR UPDATE;
 IF c.status<>'pending_review' THEN RAISE EXCEPTION 'Already reviewed' USING ERRCODE='23514'; END IF;
 captured := jsonb_build_object('id',c.id,'category',c.category,'manufacturer',c.manufacturer,'model',c.model,
   'part_number',c.part_number,'specifications',c.specifications,'source_url',c.source_url,'provenance',c.provenance,'status',c.status);
 IF p_decision IS NULL OR p_decision NOT IN ('verified','rejected') OR jsonb_typeof(p_review) IS DISTINCT FROM 'object'
   OR p_review->'snapshot' IS DISTINCT FROM captured OR p_review->'acknowledged' IS DISTINCT FROM 'true'::jsonb
   OR p_review->>'acknowledgmentVersion' IS DISTINCT FROM (CASE WHEN p_decision='verified' THEN 'approve-v2' ELSE 'reject-v2' END)
   OR jsonb_typeof(p_review->'acknowledgmentText') IS DISTINCT FROM 'string'
   OR length(p_review->>'acknowledgmentText') NOT BETWEEN 20 AND 1000
   OR jsonb_typeof(p_review->'note') IS DISTINCT FROM 'string' OR length(p_review->>'note')>1000
   OR jsonb_typeof(p_review->'summary') IS DISTINCT FROM 'string'
   OR length(p_review->>'summary') NOT BETWEEN 1 AND 30000
   OR (p_review-ARRAY['snapshot','acknowledged','acknowledgmentVersion','acknowledgmentText','note','summary','rights','rightsOrigin'])<>'{}'::jsonb
 THEN RAISE EXCEPTION 'Explicit bound review required' USING ERRCODE='23514'; END IF;
 -- Non-JSON historical provenance can be rejected, never silently approved.
 BEGIN original := c.provenance::jsonb; EXCEPTION WHEN invalid_text_representation THEN original := '{}'::jsonb; END;
 IF p_decision='rejected' AND length(btrim(p_review->>'note'))<20 THEN RAISE EXCEPTION 'Rejection reason required' USING ERRCODE='23514'; END IF;
 IF p_decision='verified' THEN
   IF c.source_url IS NULL OR c.source_url !~ '^https://[^/@[:space:]]+/'
     OR original->'identityChecked' IS DISTINCT FROM 'true'::jsonb
     OR COALESCE(original->>'observedOn','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     OR (original->>'observedOn')::date>(clock_timestamp() AT TIME ZONE 'UTC')::date
     OR jsonb_typeof(original->'evidence') IS DISTINCT FROM 'object'
     OR NOT EXISTS(SELECT 1 FROM jsonb_each(c.specifications) WHERE value<>'null'::jsonb)
     OR COALESCE(original->'license'->>'status','') IN ('restricted','conflicting')
     OR COALESCE(original->>'rights','') IN ('restricted','conflicting')
   THEN RAISE EXCEPTION 'Mandatory evidence missing or conflicting' USING ERRCODE='23514'; END IF;
   FOR fact IN SELECT * FROM jsonb_each(c.specifications) LOOP
     IF fact.value<>'null'::jsonb AND
       ((original->'evidence'->fact.key->>'state') IS DISTINCT FROM 'manufacturer_confirmed'
         OR COALESCE(length(btrim(original->'evidence'->fact.key->>'locator')),0)=0)
     THEN RAISE EXCEPTION 'Field evidence missing' USING ERRCODE='23514'; END IF;
     IF fact.value='null'::jsonb AND length(btrim(p_review->>'note'))<20
     THEN RAISE EXCEPTION 'Exception explanation required' USING ERRCODE='23514'; END IF;
   END LOOP;
   IF EXISTS(SELECT 1 FROM jsonb_each(original->'evidence') e
      WHERE e.value->>'state' IN ('conflicting','needs_review') OR NOT (c.specifications ? e.key))
   THEN RAISE EXCEPTION 'Unresolved evidence' USING ERRCODE='23514'; END IF;
   IF jsonb_typeof(p_review->'rights') IS DISTINCT FROM 'object'
     OR COALESCE(length(btrim(p_review->'rights'->>'basis')),0) NOT BETWEEN 20 AND 1000
     OR COALESCE(p_review->'rights'->>'evidenceUrl','') !~ '^https://[^/@[:space:]]+/'
     OR COALESCE(length(btrim(p_review->'rights'->>'attribution')),0) NOT BETWEEN 3 AND 1000
      OR COALESCE(p_review->>'rightsOrigin','') NOT IN ('recorded_metadata','recorded_legacy_text','reviewer_resolution')
   THEN RAISE EXCEPTION 'Documented rights assessment required' USING ERRCODE='23514'; END IF;
   IF p_review->>'rightsOrigin'='recorded_metadata' AND
     (COALESCE(original->'license'->>'status','') IN ('missing','ambiguous','needs_review')
       OR p_review->'rights' IS DISTINCT FROM jsonb_build_object('basis',original->'license'->'basis',
         'evidenceUrl',original->'license'->'evidenceUrl','attribution',original->'license'->'attribution'))
   THEN RAISE EXCEPTION 'Rights resolution required' USING ERRCODE='23514'; END IF;
   IF p_review->>'rightsOrigin'='recorded_legacy_text' AND
     (COALESCE(original->'license','{}'::jsonb)<>'{}'::jsonb
       OR position('Fakt mənbəyi (ODC-By 1.0):' in COALESCE(original->>'notes',''))=0
       OR COALESCE(original->>'notes','') !~ 'https://github\.com/buildcores/buildcores-open-db/blob/[a-f0-9]{40}/'
       OR position('Mənbə: BuildCores OpenDB https://github.com/buildcores/buildcores-open-db/' in COALESCE(c.specifications->>'summaryAz',''))=0
       OR position('ODC-By 1.0 https://opendatacommons.org/licenses/by/1-0/' in COALESCE(c.specifications->>'summaryAz',''))=0
       OR p_review->'rights' IS DISTINCT FROM jsonb_build_object('basis',original->'notes',
         'evidenceUrl','https://opendatacommons.org/licenses/by/1-0/','attribution',c.specifications->'summaryAz'))
   THEN RAISE EXCEPTION 'Exact recorded rights evidence required' USING ERRCODE='23514'; END IF;
 END IF;
 reviewed_at := clock_timestamp();
 audit := p_review || jsonb_build_object('policy','owner-review-web-v2','reviewType','Owner Review',
   'independentThirdParty',false,'ownerUserId',p_actor,'ownerName',actual_name,'reviewedAt',reviewed_at,
   'decision',p_decision,'originalProvenance',c.provenance,'recordedObservedOn',original->'observedOn',
   'confirmedFacts',CASE WHEN p_decision='verified' THEN
     (SELECT jsonb_object_agg(key,value) FROM jsonb_each(c.specifications) WHERE value<>'null'::jsonb) ELSE '{}'::jsonb END,
   'confirmedEvidence',CASE WHEN p_decision='verified' THEN original->'evidence' ELSE '{}'::jsonb END,
   'authentication','current-owner-session/recent-login-15m');
 RETURN catalog.review_candidate(p_candidate,p_decision,'Owner Review: ' || actual_name,audit::text);
END $$;
REVOKE ALL ON FUNCTION catalog.owner_review_read_v2(text,text,uuid,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION catalog.owner_review_decide_v2(text,text,uuid,text,jsonb) FROM PUBLIC;
GRANT CREATE ON SCHEMA catalog TO azurapc_review_owner;
ALTER FUNCTION catalog.owner_review_read_v2(text,text,uuid,integer) OWNER TO azurapc_review_owner;
ALTER FUNCTION catalog.owner_review_decide_v2(text,text,uuid,text,jsonb) OWNER TO azurapc_review_owner;
REVOKE CREATE ON SCHEMA catalog FROM azurapc_review_owner;
GRANT EXECUTE ON FUNCTION catalog.owner_review_read_v2(text,text,uuid,integer) TO azurapc_review_service;
GRANT EXECUTE ON FUNCTION catalog.owner_review_decide_v2(text,text,uuid,text,jsonb) TO azurapc_review_service;
-- Retire the web v1 write capability, not the separate maintenance operator.
REVOKE EXECUTE ON FUNCTION catalog.owner_review_decide(text,text,uuid,text,jsonb) FROM azurapc_review_service;
