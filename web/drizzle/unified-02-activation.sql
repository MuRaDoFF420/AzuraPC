-- Only an authorized database operator can issue or withdraw a startup approval.
CREATE TABLE public.runtime_approval (
  id uuid PRIMARY KEY, origin text NOT NULL CHECK(origin IN
    ('http://127.0.0.1:3000','https://azurapc.site','http://127.0.0.1:49182')),
  google_client text, delivery text CHECK(delivery IN ('gmail','loopback')),
  registry jsonb, lifecycle boolean NOT NULL, deletion boolean NOT NULL,
  approved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK(NOT deletion OR (registry IS NOT NULL AND lifecycle)),
  CHECK((origin='http://127.0.0.1:49182')=(current_database()='azurapc_phase2a_test')),
  CHECK(delivery IS DISTINCT FROM 'loopback' OR current_database()='azurapc_phase2a_test')
);
REVOKE ALL ON public.runtime_approval FROM PUBLIC,azurapc_runtime;
GRANT SELECT ON public.runtime_approval TO azurapc_runtime;
