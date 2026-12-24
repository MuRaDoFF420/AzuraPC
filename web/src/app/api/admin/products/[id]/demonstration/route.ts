import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/connection";
import { authorizeAdmin } from "@/lib/session";
import { databaseCode } from "@/features/catalog/draft-service";

export const runtime = "nodejs";
const input = z.object({ version: z.string().regex(/^[1-9]\d{0,17}$/), reason: z.string().trim().min(10).max(1000) }).strict();
const reply = (status: number, error: string) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await authorizeAdmin(request.headers);
  if (access.status !== 200) return reply(access.status, "Administrator girişi tələb olunur.");
  const origin = new URL(process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3000").origin;
  if (request.headers.get("origin") !== origin || request.headers.get("sec-fetch-site") === "cross-site") return reply(403, "Sorğunun mənbəyi qəbul edilmir.");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || request.headers.get("content-type") !== "application/json" || request.headers.has("content-encoding")) return reply(422, "Məhsul və ya məlumat formatı uyğun deyil.");
  let data: z.infer<typeof input>;
  try {
    const reader = request.body?.getReader(); if (!reader) return reply(400, "Məlumat yoxdur.");
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) { const part = await reader.read(); if (part.done) break; size += part.value.byteLength; if (size > 8192) { await reader.cancel(); return reply(413, "Məlumat çox böyükdür."); } chunks.push(part.value); }
    data = input.parse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch { return reply(422, "Versiya və səbəbi yoxlayın."); }
  try {
    const result = await db.execute<{ saved: object }>(sql`SELECT catalog.mark_product_demonstration(${id}::uuid,${data.version}::bigint,${access.session.user.id},${access.session.session.id},${data.reason}) AS saved`);
    return Response.json(result.rows[0].saved, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const code = databaseCode(error);
    if (code === "40001") return reply(409, "Məhsul dəyişdirilib. Səhifəni yeniləyin.");
    if (code === "23514") return reply(422, "Nümayiş statusu yalnız uyğun təsdiqlənmiş qaralama üçün seçilə bilər.");
    if (code === "42501") return reply(403, "Administrator icazəsi dəyişib.");
    return reply(503, "Nümayiş statusu qeyd edilmədi. Cari məlumatları yeniləyin.");
  }
}
