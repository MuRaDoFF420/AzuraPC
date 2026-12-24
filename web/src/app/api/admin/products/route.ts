import { sql } from "drizzle-orm";
import { db } from "@/db/connection";
import { authorizeAdmin } from "@/lib/session";
import { commercialInput } from "@/features/catalog/commercial";
import { databaseCode } from "@/features/catalog/draft-service";

function response(status: number, data: object) { return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } }); }
export async function POST(request: Request) {
  const access = await authorizeAdmin(request.headers);
  if (access.status !== 200) return response(access.status, { error: "Administrator girişi tələb olunur." });
  const expected = new URL(process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3000").origin;
  if (request.headers.get("origin") !== expected || request.headers.get("sec-fetch-site") === "cross-site") return response(403, { error: "Sorğunun mənbəyi qəbul edilmir." });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return response(415, { error: "JSON məlumatı tələb olunur." });
  let body: unknown;
  try {
    const reader = request.body?.getReader();
    if (!reader) return response(400, { error: "Məlumat yoxdur." });
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) { const part = await reader.read(); if (part.done) break; size += part.value.byteLength; if (size > 8192) { await reader.cancel(); return response(413, { error: "Məlumat çox böyükdür." }); } chunks.push(part.value); }
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch { return response(400, { error: "Məlumat oxunmadı." }); }
  const parsed = commercialInput.safeParse(body);
  if (!parsed.success) return response(422, { error: "Məlumatları yoxlayın.", fields: parsed.error.flatten().fieldErrors });
  const data = parsed.data;
  try {
    const result = await db.execute<{ saved: { id: string; version: string } }>(sql`SELECT catalog.save_draft(
      ${data.action === "update" ? data.id : null}::uuid,${data.action === "create" ? data.canonicalId : null}::uuid,
      ${data.action === "update" ? data.version : null}::bigint,${data.price}::integer,${data.stock}::integer,
      ${data.availability},${access.session.user.id},${data.reason}) AS saved`);
    return response(data.action === "create" ? 201 : 200, result.rows[0].saved);
  } catch (error) {
    const code = databaseCode(error);
    if (code === "40001") return response(409, { error: "Məhsul başqa administrator tərəfindən dəyişdirilib. Cari məlumatları yenidən yükləyin." });
    if (code === "23505") return response(409, { error: "Bu kanonik model üçün mağaza məhsulu artıq var." });
    if (["23514", "23503", "22003"].includes(code ?? "")) return response(422, { error: "Model artıq uyğun deyil və ya kommersiya məlumatı etibarsızdır." });
    if (["42883", "42501"].includes(code ?? "")) return response(503, { error: "Məhsul xidməti migrasiya təsdiqini gözləyir." });
    return response(500, { error: "Məhsul saxlanmadı. Yenidən cəhd edin." });
  }
}
