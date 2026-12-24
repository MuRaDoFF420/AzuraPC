-- Forward only, after proposed-legal-acceptance. No inference from legacy rows.
BEGIN;
SET LOCAL lock_timeout='5s';
CREATE TABLE public.document_revision (
 kind text CHECK(kind IN ('terms','privacy')), version text CHECK(length(version)>0),
 content text NOT NULL CHECK(length(content)>0),
 digest text NOT NULL CHECK(digest=encode(sha256(convert_to(content,'UTF8')),'hex')),
 effective_at timestamptz, PRIMARY KEY(kind,version)
);
CREATE TABLE public.document_receipt (
 user_id text REFERENCES public."user"(id) ON DELETE RESTRICT,
 kind text, version text, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,kind,version),
 FOREIGN KEY(kind,version) REFERENCES public.document_revision(kind,version)
);
CREATE FUNCTION public.reject_evidence_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable evidence'; END $$;
CREATE TRIGGER immutable_revision BEFORE UPDATE OR DELETE ON public.document_revision
 FOR EACH ROW EXECUTE FUNCTION public.reject_evidence_change();
CREATE TRIGGER immutable_receipt BEFORE UPDATE OR DELETE ON public.document_receipt
 FOR EACH ROW EXECUTE FUNCTION public.reject_evidence_change();
CREATE TRIGGER preserve_legacy BEFORE UPDATE OR DELETE ON public.legal_acceptance
 FOR EACH ROW EXECUTE FUNCTION public.reject_evidence_change();
REVOKE ALL ON public.legal_acceptance FROM azurapc_runtime;
REVOKE ALL ON public.document_revision,public.document_receipt FROM PUBLIC;
GRANT SELECT ON public.document_revision,public.document_receipt TO azurapc_runtime;
GRANT INSERT(user_id,kind,version) ON public.document_receipt TO azurapc_runtime;
COMMIT;
