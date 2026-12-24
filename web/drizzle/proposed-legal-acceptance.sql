-- PROPOSED ONLY — do not apply to a persistent database without legal review,
-- the owner’s activation approval, a tested backup and an exact rollback plan.
-- It records distinct Terms acceptance and Privacy acknowledgement from one UI
-- control.  Existing accounts are intentionally not backfilled.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE public.legal_acceptance (
  user_id text PRIMARY KEY REFERENCES public."user"(id) ON DELETE CASCADE,
  terms_version text NOT NULL,
  privacy_version text NOT NULL,
  terms_accepted_at timestamptz NOT NULL,
  privacy_acknowledged_at timestamptz NOT NULL,
  CONSTRAINT legal_acceptance_versions_present CHECK (length(terms_version) > 0 AND length(privacy_version) > 0)
);

REVOKE ALL ON TABLE public.legal_acceptance FROM PUBLIC;
-- The application runtime needs these limited operations to record and verify
-- its own authenticated users. No DELETE privilege is granted.
GRANT SELECT, INSERT, UPDATE ON TABLE public.legal_acceptance TO azurapc_runtime;
COMMIT;
