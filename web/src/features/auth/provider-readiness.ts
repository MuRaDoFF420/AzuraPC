import { sql } from "drizzle-orm";
import { db } from "@/db/connection";

// A relation name alone is not evidence of an active uniqueness guarantee.
export async function providerIdentityReady(): Promise<boolean> {
  const result = await db.execute(sql`
    select count(*) = 2 as ready
    from pg_index i join pg_class c on c.oid = i.indexrelid
    where i.indrelid = 'public.account'::regclass
      and i.indisunique and i.indisvalid and i.indisready
      and i.indpred is null and i.indexprs is null and i.indnkeyatts = 2
      and (
        (c.relname = 'account_provider_identity_unique'
          and pg_get_indexdef(i.indexrelid, 1, true) = 'provider_id'
          and pg_get_indexdef(i.indexrelid, 2, true) = 'account_id')
        or (c.relname = 'account_user_provider_unique'
          and pg_get_indexdef(i.indexrelid, 1, true) = 'user_id'
          and pg_get_indexdef(i.indexrelid, 2, true) = 'provider_id')
      )`);
  return result.rows[0]?.ready === true;
}
