CREATE TABLE workspace.quote_request (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id text NOT NULL REFERENCES public."user"(id),
 request_key uuid NOT NULL, request_hash text NOT NULL CHECK(length(request_hash)=64), UNIQUE(owner_id,request_key),
 created_at timestamptz NOT NULL DEFAULT now(), contact jsonb NOT NULL CHECK(jsonb_typeof(contact)='object' AND contact<>'{}'),
 message text NOT NULL CHECK(length(message)<=2000), consent_version text NOT NULL,
 consent_notice text NOT NULL, consent_at timestamptz NOT NULL DEFAULT now(),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot->'items')='array' AND jsonb_array_length(snapshot->'items') BETWEEN 1 AND 64),
 needs_review boolean NOT NULL, unknown_ack boolean NOT NULL CHECK(NOT needs_review OR unknown_ack)
);
CREATE INDEX quote_customer_inbox ON workspace.quote_request(owner_id,created_at DESC,id);
CREATE INDEX quote_admin_inbox ON workspace.quote_request(created_at DESC,id);
CREATE TABLE workspace.quote_event (
 quote_id uuid NOT NULL REFERENCES workspace.quote_request(id), seq integer NOT NULL CHECK(seq>0),
 status text NOT NULL CHECK(status IN ('under_review','responded','closed','cancelled')),
 reply text NOT NULL DEFAULT '' CHECK(length(reply)<=2000), created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(quote_id,seq)
);
ALTER TABLE workspace.quote_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace.quote_event ENABLE ROW LEVEL SECURITY;
CREATE POLICY submit_quote ON workspace.quote_request FOR INSERT TO azurapc_runtime WITH CHECK(owner_id=workspace.actor('customer'));
CREATE POLICY own_quote ON workspace.quote_request FOR SELECT TO azurapc_runtime USING(owner_id=workspace.actor('customer'));
CREATE POLICY visible_event ON workspace.quote_event FOR SELECT TO azurapc_runtime USING(EXISTS(SELECT FROM workspace.quote_request q WHERE q.id=quote_id));
GRANT SELECT, INSERT(owner_id,request_key,request_hash,contact,message,consent_version,consent_notice,snapshot,needs_review,unknown_ack)
 ON workspace.quote_request TO azurapc_runtime;
GRANT SELECT ON workspace.quote_event TO azurapc_runtime;
