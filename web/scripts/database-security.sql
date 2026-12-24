-- Reviewed additive local security setup. Run as the existing database owner.
-- The dedicated runtime role must already exist, without role memberships.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM azurapc_runtime;
GRANT USAGE ON SCHEMA public TO azurapc_runtime;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, azurapc_runtime;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, azurapc_runtime;
GRANT SELECT, INSERT, DELETE ON public."user" TO azurapc_runtime;
GRANT UPDATE (name, email, email_verified, image, updated_at) ON public."user" TO azurapc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.account, public.session, public.verification TO azurapc_runtime;

CREATE OR REPLACE FUNCTION public.enforce_customer_registration() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF current_user = 'azurapc_runtime' AND NEW.role::text <> 'customer' THEN
    RAISE EXCEPTION 'Privileged registration is forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_customer_registration() FROM PUBLIC;
CREATE OR REPLACE TRIGGER enforce_customer_registration
BEFORE INSERT ON public."user" FOR EACH ROW EXECUTE FUNCTION public.enforce_customer_registration();

CREATE SCHEMA IF NOT EXISTS maintenance;
REVOKE ALL ON SCHEMA maintenance FROM PUBLIC, azurapc_runtime;
CREATE TABLE IF NOT EXISTS maintenance.admin_assignment (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id text NOT NULL,
  previous_role text NOT NULL,
  new_role text NOT NULL CHECK (new_role IN ('customer', 'admin')),
  database_actor text NOT NULL,
  reason text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON ALL TABLES IN SCHEMA maintenance FROM PUBLIC, azurapc_runtime;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA maintenance FROM PUBLIC, azurapc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, azurapc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
