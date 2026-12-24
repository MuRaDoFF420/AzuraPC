import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/connection";
import { getServerSession } from "@/lib/session";
import { databaseCode } from "@/features/catalog/draft-service";
import { hasCurrentLegalAcceptance, legalAcceptanceEnabled } from "@/features/legal/acceptance";

export type Actor = NonNullable<Awaited<ReturnType<typeof getServerSession>>>;
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export class WorkflowError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
export const absent = () => new WorkflowError(404, "Qeyd tapılmadı.");
export const conflict = () => new WorkflowError(409, "Məlumat dəyişib. Səhifəni yeniləyin.");
export function uuid(value: string) { if (!z.uuid().safeParse(value).success) throw absent(); return value; }
export function fingerprint(input: unknown) { return createHash("sha256").update(JSON.stringify(input)).digest("hex"); }
export async function scoped<T>(actor: Actor, fn: (tx: Tx) => Promise<T>, serialize = false) {
  return db.transaction(async tx => {
    await tx.execute(sql`select set_config('azurapc.workspace_session',${actor.session.id},true)`);
    if (serialize) await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${actor.user.id},7342))`);
    const identity = await tx.execute(sql`select workspace.actor(${actor.user.role}) as id`);
    if (identity.rows[0]?.id !== actor.user.id) throw new WorkflowError(401, "Sessiya bitib. Yenidən daxil olun.");
    return fn(tx);
  });
}
export async function body<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") throw new WorkflowError(415,"JSON məlumatı tələb olunur.");
  const reader = request.body?.getReader();
  if (!reader) throw new WorkflowError(400,"Məlumat yoxdur.");
  let size=0; const chunks: Uint8Array[]=[];
  for (;;) {
    const part=await reader.read(); if (part.done) break;
    size+=part.value.length; if (size>16384) { await reader.cancel(); throw new WorkflowError(413,"Sorğu çox böyükdür."); }
    chunks.push(part.value);
  }
  let input:unknown;
  try { input=JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new WorkflowError(400,"Məlumat oxunmadı."); }
  const result=schema.safeParse(input);
  if (!result.success) throw new WorkflowError(422,"Daxil edilmiş məlumatları yoxlayın.");
  return result.data;
}
export function listOffset(request: Request) {
  const page=Number(new URL(request.url).searchParams.get("page") ?? 1);
  if (!Number.isSafeInteger(page) || page<1 || page>10000) throw new WorkflowError(400,"Səhifə yanlışdır.");
  return (page-1)*20;
}
export async function endpoint(req:Request, role:"admin"|"customer", fn:(actor:Actor)=>Promise<unknown>, status=200) {
  const send=(s:number,data:unknown)=>Response.json(data,{status:s,headers:{"Cache-Control":"private, no-store",Vary:"Cookie"}});
  try {
    const actor=await getServerSession(req.headers);
    if (!actor) return send(401,{error:"Hesaba daxil olun."});
    if (actor.user.role!==role) return send(403,{error:"Bu əməliyyata icazəniz yoxdur."});
    if (legalAcceptanceEnabled() && role === "customer" && !(await hasCurrentLegalAcceptance(actor.user.id))) {
      return send(428,{error:"Davam etmək üçün hüquqi mətnləri qəbul edin."});
    }
    if (req.method!=="GET" && (req.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL!).origin || req.headers.get("sec-fetch-site")==="cross-site"))
      return send(403,{error:"Sorğunun mənbəyi qəbul edilmir."});
    return send(status,await fn(actor));
  } catch(error) {
    if (error instanceof WorkflowError) return send(error.status,{error:error.message});
    if (["40001","23505"].includes(databaseCode(error) ?? "")) return send(409,{error:conflict().message});
    return send(503,{error:"Xidmət hazırda əlçatan deyil. Yenidən cəhd edin."});
  }
}
