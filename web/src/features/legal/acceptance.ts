import { sql } from "drizzle-orm";
import { db } from "@/db/connection";
import { revisions } from "./revisions";
import { approvedRegistryPins, loadApprovedRegistry } from "./registry";
import { featureEnabled } from "@/lib/activation";
import { documents } from "./documents";

/**
 * Deliberately opt-in.  A deployed database must first receive the reviewed
 * forward migration and a separately approved activation before this is true.
 */
export function legalAcceptanceEnabled(env: Record<string, string | undefined> = process.env) {
  return featureEnabled("legal",env) || (process.env.AZURAPC_MVP_SEALED !== "1" && env.AZURAPC_ENV === "test" && env.LEGAL_ACCEPTANCE_ENFORCED === "true");
}

export function receiptVersions() {
  return featureEnabled("legal") ? approvedRegistryPins() : documents;
}

export async function pendingDocuments(userId: string) {
  if (featureEnabled("legal")) {
    const current = await loadApprovedRegistry(db.$client, process.env, userId);
    return [current.terms,current.privacy].filter(d=>!d.received).map(d=>d.kind);
  }
  const current=revisions();
  const result=await db.execute(sql`select r.kind from public.document_receipt r
    join public.document_revision d using(kind,version)
    join jsonb_to_recordset(${JSON.stringify(current)}::jsonb) x(kind text,version text,digest text)
    using(kind,version,digest) where r.user_id=${userId}`);
  return current.filter(d=>!result.rows.some(row=>row.kind===d.kind)).map(d=>d.kind);
}

export async function recordLegalAcceptance(userId: string, kinds: ("terms"|"privacy")[]) {
  const registry = featureEnabled("legal") ? await loadApprovedRegistry(db.$client) : null;
  const current = registry ? [registry.terms,registry.privacy] : revisions();
  await db.transaction(async tx=>{
    for(const {kind,version,digest} of current.filter(d=>kinds.includes(d.kind))){
      const match=await tx.execute(sql`select 1 from public.document_revision
        where kind=${kind} and version=${version} and digest=${digest}`);
      if(!match.rowCount) throw new Error("Sənədin versiyası təsdiqlənməyib.");
      await tx.execute(sql`insert into public.document_receipt(user_id,kind,version)
        values(${userId},${kind},${version}) on conflict do nothing`);
    }
  });
}

export async function hasCurrentLegalAcceptance(userId: string) {
  return !(await pendingDocuments(userId)).length;
}

export async function requireCurrentLegalAcceptance(userId: string, role: string) {
  return !legalAcceptanceEnabled() || role === "admin" || await hasCurrentLegalAcceptance(userId);
}
