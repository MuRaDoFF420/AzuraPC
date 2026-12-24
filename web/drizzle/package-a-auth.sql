-- Forward-only; protected activation and separate owner approval required.
-- Existing duplicates fail without automatic merging or deletion.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
CREATE UNIQUE INDEX account_provider_identity_unique ON public.account (provider_id, account_id);
CREATE UNIQUE INDEX account_user_provider_unique ON public.account (user_id, provider_id);
COMMIT;
