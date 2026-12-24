CREATE SCHEMA workspace;
REVOKE ALL ON SCHEMA workspace FROM PUBLIC;
GRANT USAGE ON SCHEMA workspace TO azurapc_runtime;

-- Transaction-local context is set only after Better Auth validates the cookie.
CREATE FUNCTION workspace.actor(required_role text) RETURNS text LANGUAGE sql STABLE
SET search_path=pg_catalog AS $$
 SELECT u.id FROM public.session s JOIN public."user" u ON s.user_id=u.id
 WHERE s.id=current_setting('azurapc.workspace_session',true) AND s.expires_at>statement_timestamp()
 AND u.role::text=required_role
$$;
REVOKE ALL ON FUNCTION workspace.actor(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION workspace.actor(text) TO azurapc_runtime;
CREATE TABLE workspace.saved_build (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id text NOT NULL REFERENCES public."user"(id),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 100), version integer NOT NULL DEFAULT 1 CHECK(version>0),
 request_key uuid NOT NULL, request_hash text NOT NULL CHECK(length(request_hash)=64), UNIQUE(owner_id,request_key),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX saved_build_owner_order ON workspace.saved_build(owner_id,updated_at DESC,id);
CREATE TABLE workspace.build_item (
 build_id uuid NOT NULL REFERENCES workspace.saved_build(id) ON DELETE CASCADE,
 ordinal smallint NOT NULL CHECK(ordinal BETWEEN 0 AND 63), canonical_id uuid NOT NULL REFERENCES catalog.canonical_component(id),
 offer_id uuid REFERENCES catalog.store_product(id), category catalog.category NOT NULL, label text NOT NULL,
 quantity smallint NOT NULL CHECK(quantity BETWEEN 1 AND 64), PRIMARY KEY(build_id,ordinal), UNIQUE(build_id,canonical_id)
);
ALTER TABLE workspace.saved_build ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace.build_item ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_build ON workspace.saved_build TO azurapc_runtime
 USING(owner_id=workspace.actor('customer')) WITH CHECK(owner_id=workspace.actor('customer'));
CREATE POLICY own_item ON workspace.build_item TO azurapc_runtime
 USING(EXISTS(SELECT FROM workspace.saved_build b WHERE b.id=build_id))
 WITH CHECK(EXISTS(SELECT FROM workspace.saved_build b WHERE b.id=build_id));
GRANT SELECT, DELETE, INSERT(owner_id,name,request_key,request_hash), UPDATE(name,version,updated_at)
 ON workspace.saved_build TO azurapc_runtime;
GRANT SELECT,INSERT,DELETE ON workspace.build_item TO azurapc_runtime;
