-- No automatic approval, text, receipt or inference from signup history.
CREATE TABLE public.document_revision (
  kind text CHECK(kind IN ('terms','privacy','cookies','account-deletion')),
  version text CHECK(length(version) BETWEEN 1 AND 128 AND version !~* '-l[1-4]$'),
  content text NOT NULL CHECK(length(content)>0),
  digest text NOT NULL CHECK(digest=encode(sha256(convert_to(content,'UTF8')),'hex')),
  effective_at timestamptz NOT NULL CHECK(isfinite(effective_at)),
  PRIMARY KEY(kind,version)
);
CREATE TABLE public.document_receipt (
  user_id text NOT NULL REFERENCES public."user"(id) ON DELETE RESTRICT,
  kind text CHECK(kind IN ('terms','privacy')), version text,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(user_id,kind,version),
  FOREIGN KEY(kind,version) REFERENCES public.document_revision(kind,version)
);
CREATE FUNCTION public.reject_evidence_change() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN RAISE EXCEPTION 'Immutable evidence'; END $$;
CREATE TRIGGER immutable_revision BEFORE UPDATE OR DELETE ON public.document_revision
 FOR EACH ROW EXECUTE FUNCTION public.reject_evidence_change();
CREATE TRIGGER immutable_receipt BEFORE UPDATE ON public.document_receipt
 FOR EACH ROW EXECUTE FUNCTION public.reject_evidence_change();
REVOKE ALL ON public.document_revision,public.document_receipt FROM PUBLIC,azurapc_runtime;
GRANT SELECT ON public.document_revision,public.document_receipt TO azurapc_runtime;
GRANT INSERT(user_id,kind,version) ON public.document_receipt TO azurapc_runtime;
