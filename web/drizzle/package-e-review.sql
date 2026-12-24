CREATE ROLE azurapc_quote_reviewer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
CREATE TABLE workspace.quote_review_note (
 quote_id uuid NOT NULL,seq integer NOT NULL,actor_id text NOT NULL REFERENCES public."user"(id),
 previous_status text NOT NULL,note text NOT NULL CHECK(length(btrim(note)) BETWEEN 1 AND 2000),
 technical_reviewed boolean NOT NULL,PRIMARY KEY(quote_id,seq),
 FOREIGN KEY(quote_id,seq) REFERENCES workspace.quote_event(quote_id,seq)
);
ALTER TABLE workspace.quote_review_note ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_inbox ON workspace.quote_request FOR SELECT TO azurapc_runtime,azurapc_quote_reviewer
 USING(workspace.actor('admin') IS NOT NULL);
CREATE POLICY admin_history ON workspace.quote_event FOR SELECT TO azurapc_quote_reviewer USING(workspace.actor('admin') IS NOT NULL);
CREATE POLICY admin_event_write ON workspace.quote_event FOR INSERT TO azurapc_quote_reviewer WITH CHECK(workspace.actor('admin') IS NOT NULL);
CREATE POLICY private_notes ON workspace.quote_review_note FOR SELECT TO azurapc_runtime USING(workspace.actor('admin') IS NOT NULL);
CREATE POLICY audit_write ON workspace.quote_review_note FOR INSERT TO azurapc_quote_reviewer WITH CHECK(actor_id=workspace.actor('admin'));
GRANT SELECT ON workspace.quote_review_note TO azurapc_runtime;
GRANT USAGE ON SCHEMA public,workspace TO azurapc_quote_reviewer;
GRANT SELECT(id,user_id,expires_at) ON public.session TO azurapc_quote_reviewer;
GRANT SELECT(id,role) ON public."user" TO azurapc_quote_reviewer;
GRANT EXECUTE ON FUNCTION workspace.actor(text) TO azurapc_quote_reviewer;
GRANT SELECT(id,needs_review) ON workspace.quote_request TO azurapc_quote_reviewer;
GRANT SELECT, INSERT(quote_id,seq,status,reply) ON workspace.quote_event TO azurapc_quote_reviewer;
GRANT INSERT ON workspace.quote_review_note TO azurapc_quote_reviewer;
CREATE FUNCTION workspace.advance_quote(q uuid,expected integer,target text,private_note text,public_reply text,reviewed boolean) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor text := workspace.actor('admin'); old_status text; n integer; needs boolean;
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(q::text,917));
 SELECT needs_review INTO needs FROM workspace.quote_request WHERE id=q;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing request' USING ERRCODE='P0002'; END IF;
 SELECT seq,status INTO n,old_status FROM workspace.quote_event WHERE quote_id=q ORDER BY seq DESC LIMIT 1;
 n:=coalesce(n,0);old_status:=coalesce(old_status,'new');
 IF n IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Stale review' USING ERRCODE='40001'; END IF;
 IF target IS NULL OR NOT ((old_status='new' AND target='under_review') OR
   (old_status='under_review' AND target='responded') OR (old_status='responded' AND target='closed') OR
   (old_status IN ('new','under_review') AND target='cancelled' AND coalesce(current_setting('azurapc.admin_cancel',true),'')='on'))
 THEN RAISE EXCEPTION 'Invalid transition' USING ERRCODE='23514'; END IF;
 IF target='responded' AND (length(btrim(coalesce(public_reply,'')))=0 OR (needs AND reviewed IS DISTINCT FROM true))
 THEN RAISE EXCEPTION 'Review or reply missing' USING ERRCODE='23514'; END IF;
 INSERT INTO workspace.quote_event(quote_id,seq,status,reply) VALUES(q,n+1,target,public_reply);
 INSERT INTO workspace.quote_review_note VALUES(q,n+1,actor,old_status,private_note,reviewed);
 RETURN n+1;
END $$;
REVOKE ALL ON FUNCTION workspace.advance_quote(uuid,integer,text,text,text,boolean) FROM PUBLIC;
GRANT CREATE ON SCHEMA workspace TO azurapc_quote_reviewer;
ALTER FUNCTION workspace.advance_quote(uuid,integer,text,text,text,boolean) OWNER TO azurapc_quote_reviewer;
REVOKE CREATE ON SCHEMA workspace FROM azurapc_quote_reviewer;
GRANT EXECUTE ON FUNCTION workspace.advance_quote(uuid,integer,text,text,text,boolean) TO azurapc_runtime;
