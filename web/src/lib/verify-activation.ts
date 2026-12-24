import { Client } from "pg";
import { activation } from "./activation";
import { runtimeDatabase } from "./runtime-boundary";
import { loadApprovedRegistry } from "../features/legal/registry";

export async function verifyActivation(env:Record<string,string|undefined>) {
  const connectionString=runtimeDatabase(env);
  const a=activation(env);
  if (!a.active) return;
  const config={connectionTimeoutMillis:5000,statement_timeout:5000,options:"-c default_transaction_read_only=on"};
  const db=new Client({...config,connectionString});
  try {
    await db.connect();
    const match=await db.query(`SELECT FROM public.runtime_approval
      WHERE id=$1 AND origin=$2 AND google_client IS NOT DISTINCT FROM $3
      AND delivery IS NOT DISTINCT FROM $4 AND registry IS NOT DISTINCT FROM $5::jsonb
      AND lifecycle=$6 AND deletion=$7 AND approved_at<=now()
      AND current_user='azurapc_runtime'
      AND NOT has_any_column_privilege(current_user,'workspace.quote_request','INSERT')
      AND NOT has_table_privilege(current_user,'public."user"','DELETE')
       AND NOT has_table_privilege(current_user,'public.runtime_approval','INSERT,UPDATE,DELETE')
       AND NOT has_function_privilege(current_user,'public.protected_account(text,text,text,text,text)','EXECUTE')
       AND NOT has_function_privilege(current_user,'public.automated_customer_delete(text,text,text)','EXECUTE')
      AND (SELECT count(*) FROM pg_trigger WHERE tgenabled IN ('O','A') AND
        (tgrelid,tgname) IN (('public.session'::regclass,'guard_session_account'),
        ('public.verification'::regclass,'guard_verification_account'),('public."user"'::regclass,'record_erasure'),
        ('public.account'::regclass,'record_provider')))=4
      AND (SELECT count(*) FROM pg_index WHERE indrelid='public.account'::regclass AND indisunique
        AND indisvalid AND indisready AND indpred IS NULL AND indexprs IS NULL AND indnkeyatts=2
        AND (indexrelid,pg_get_indexdef(indexrelid,1,true),pg_get_indexdef(indexrelid,2,true)) IN
        (('public.account_provider_identity_unique'::regclass,'provider_id','account_id'),
        ('public.account_user_provider_unique'::regclass,'user_id','provider_id')))=2`,
      [env.AZURAPC_ACTIVATION_ID,a.origin,env.GOOGLE_CLIENT_ID||null,env.RECOVERY_DELIVERY||null,
       env.AZURAPC_LEGAL_REGISTRY||null,a.lifecycle,a.deletion]);
    if (match.rowCount!==1) throw Error();
    if (a.legal) await loadApprovedRegistry(db,env);
    if (a.lifecycle) {
      const executor=new Client({...config,connectionString:env.ACCOUNT_LIFECYCLE_DATABASE_URL});
      try {
        await executor.connect();
        const result=await executor.query(`SELECT FROM pg_roles WHERE rolname=current_user
          AND rolname='azurapc_lifecycle_executor' AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolinherit)
           AND NOT EXISTS(SELECT FROM pg_auth_members WHERE member=pg_roles.oid)
           AND has_function_privilege(current_user,'public.protected_account(text,text,text,text,text)','EXECUTE')
           AND has_function_privilege(current_user,'public.automated_customer_delete(text,text,text)','EXECUTE')
           AND NOT has_table_privilege(current_user,'public."user"','SELECT,INSERT,UPDATE,DELETE')`);
        if(result.rowCount!==1) throw Error();
      } finally {await executor.end();}
    }
  } catch {
    throw new Error("Aktivləşdirmə icazəsi və ya verilənlər bazası yoxlanılmadı.");
  } finally {await db.end();}
}
