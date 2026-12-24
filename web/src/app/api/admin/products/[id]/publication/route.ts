import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/connection";
import { authorizeAdmin } from "@/lib/session";
import { databaseCode } from "@/features/catalog/draft-service";
import { readPublicationProducts } from "@/features/catalog/publication";
import { LocalProductImageStorage } from "@/features/media/private-storage";
import { isProductImageKey, validateProductImage } from "@/features/media/validate-product-image";

export const runtime = "nodejs";
const input = z.object({ version: z.string().regex(/^[1-9]\d{0,17}$/), publish: z.boolean(), reason: z.string().trim().min(10).max(1000) }).strict();
const reply = (status: number, error: string) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await authorizeAdmin(request.headers);
  if (access.status !== 200) return reply(access.status, "Administrator girişi tələb olunur.");
  const origin = new URL(process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3000").origin;
  if (request.headers.get("origin") !== origin || request.headers.get("sec-fetch-site") === "cross-site") return reply(403, "Sorğunun mənbəyi qəbul edilmir.");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return reply(404, "Məhsul tapılmadı.");
  if (request.headers.get("content-type") !== "application/json" || request.headers.has("content-encoding")) return reply(415, "JSON məlumatı tələb olunur.");
  let data: z.infer<typeof input>;
  try {
    const reader = request.body?.getReader(); if (!reader) return reply(400, "Məlumat yoxdur.");
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > 8192) { await reader.cancel(); return reply(413, "Məlumat çox böyükdür."); } chunks.push(part.value); }
    const parsed = input.safeParse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    if (!parsed.success) return reply(422, "Versiya və səbəbi yoxlayın."); data = parsed.data;
  } catch { return reply(400, "Məlumat oxunmadı."); }
  let key: string | null = null;
  if (data.publish) {
    const result = await readPublicationProducts(request.headers, id);
    if (result.status !== 200) return reply(503, "Dərc xidməti əlçatan deyil.");
    const product = result.items[0]; if (!product) return reply(404, "Məhsul tapılmadı.");
    if (product.version !== data.version) return reply(409, "Məhsul dəyişdirilib. Səhifəni yeniləyin.");
    if (product.visualState === "placeholder" && product.imageKey === null) key = null;
    else {
      if (product.visualState !== "product_image" || !isProductImageKey(product.imageKey)) return reply(422, "Dərc üçün təsdiqlənmiş nümayiş vizualı və ya etibarlı məhsul şəkli tələb olunur.");
      key = product.imageKey;
      try { await validateProductImage(await new LocalProductImageStorage().read(product.imageKey), "image/webp"); }
      catch { return reply(422, "Şəkil mövcud deyil, oxunmur və ya etibarlı WebP deyil."); }
    }
  }
  try {
    const result = await db.execute<{ saved: object }>(sql`SELECT catalog.set_product_publication(${id}::uuid,${data.version}::bigint,${data.publish},${key},${access.session.user.id},${access.session.session.id},${data.reason}) AS saved`);
    return Response.json(result.rows[0].saved, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const code = databaseCode(error);
    if (code === "40001") return reply(409, "Məhsul dəyişdirilib. Səhifəni yeniləyin.");
    if (code === "23514") return reply(422, "Model, dərc vəziyyəti, qiymət, stok və ya əlavə edilmiş şəkil uyğun deyil.");
    if (code === "42501") return reply(403, "Administrator icazəsi dəyişib.");
    return reply(503, "Nəticə təsdiqlənmədi. Yenidən cəhddən əvvəl səhifəni yeniləyin.");
  }
}
