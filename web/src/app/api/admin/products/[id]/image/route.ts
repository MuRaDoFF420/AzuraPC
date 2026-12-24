import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/connection";
import { authorizeAdmin } from "@/lib/session";
import { databaseCode } from "@/features/catalog/draft-service";
import { validateProductImage, ProductImageError } from "@/features/media/validate-product-image";
import { LocalProductImageStorage } from "@/features/media/private-storage";
import { acquireUpload, readImageBody, UploadError } from "@/features/media/upload-limits";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" };
const reply = (status: number, error: string) => Response.json({ error }, { status, headers });
type Context = { params: Promise<{ id: string }> };
export async function POST(request: Request, context: Context) {
  const access = await authorizeAdmin(request.headers);
  if (access.status !== 200) return reply(access.status, "Administrator girişi tələb olunur.");
  const origin = new URL(process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3000").origin;
  if (request.headers.get("origin") !== origin || request.headers.get("sec-fetch-site") === "cross-site") return reply(403, "Sorğunun mənbəyi qəbul edilmir.");
  const { id } = await context.params;
  const version = request.headers.get("x-product-version");
  let reason: string;
  try { reason = decodeURIComponent(request.headers.get("x-image-reason") ?? ""); } catch { return reply(422, "Səbəb etibarsızdır."); }
  if (!z.uuid().safeParse(id).success || !version || !/^[1-9]\d{0,17}$/.test(version) || reason.trim().length < 10 || reason.length > 1000) return reply(422, "Məhsul, versiya və səbəbi yoxlayın.");
  const mime = request.headers.get("content-type") ?? "";
  if (!["image/png", "image/jpeg", "image/webp"].includes(mime) || request.headers.has("content-encoding")) return reply(415, "Yalnız PNG, JPEG və WebP şəkilləri qəbul edilir.");
  let release: (() => void) | undefined;
  try {
    release = acquireUpload(access.session.user.id);
    const current = await db.execute<{ image: { version: string } | null }>(sql`SELECT catalog.read_product_image(${id}::uuid) AS image`);
    if (!current.rows[0].image) return reply(404, "Qaralama və ya dərc edilmiş nümayiş vizualı tapılmadı.");
    if (current.rows[0].image.version !== version) return reply(409, "Məhsul dəyişdirilib. Cari məlumatları yenidən yükləyin.");
    const image = await validateProductImage(await readImageBody(request), mime);
    const storage = new LocalProductImageStorage();
    await db.execute(sql`SELECT catalog.prepare_product_image(${id}::uuid,${version}::bigint,${image.key},${access.session.user.id},${access.session.session.id})`);
    await storage.create(image.key, image.bytes);
    const result = await db.execute<{ saved: { id: string; version: string } }>(sql`SELECT catalog.attach_product_image(${id}::uuid,${version}::bigint,${image.key},${access.session.user.id},${access.session.session.id},${reason}) AS saved`);
    return Response.json(result.rows[0].saved, { headers });
  } catch (error) {
    // Never delete on an ambiguous DB failure: COMMIT may have succeeded. Durable pending/retired records drive operator cleanup.
    if (error instanceof UploadError) return reply(error.status, error.message);
    if (error instanceof ProductImageError) return reply(error.code === "SIZE" ? 413 : 422, error.message);
    const code = databaseCode(error);
    if (code === "40001") return reply(409, "Məhsul dəyişdirilib. Cari məlumatları yenidən yükləyin.");
    if (code === "23514") return reply(422, "Qaralama artıq şəkil dəyişiklikləri üçün uyğun deyil.");
    if (["42501", "42883"].includes(code ?? "")) return reply(503, "Şəkil xidməti əlçatan deyil və ya giriş icazəsi dəyişib.");
    return reply(503, "Şəkil saxlanmadı və ya nəticə təsdiqlənmədi. Cari məlumatları yenidən yükləyin.");
  } finally { release?.(); }
}
export async function GET(request: Request, context: Context) {
  const access = await authorizeAdmin(request.headers);
  if (access.status !== 200) return reply(access.status, "Administrator girişi tələb olunur.");
  if (request.headers.get("sec-fetch-site") === "cross-site") return reply(403, "Sorğunun mənbəyi qəbul edilmir.");
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return reply(404, "Şəkil tapılmadı.");
  try {
    const result = await db.execute<{ image: { key: `products/${string}.webp` | null } | null }>(sql`SELECT catalog.read_product_image(${id}::uuid) AS image`);
    const key = result.rows[0].image?.key;
    if (!key) return reply(404, "Məhsul şəkli əlavə edilməyib; təsdiqlənmiş nümayiş vizualı ayrıca göstərilir.");
    const bytes = await new LocalProductImageStorage().read(key);
    return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/webp", "Content-Length": String(bytes.length), "Content-Disposition": "inline; filename=product.webp" } });
  } catch { return reply(503, "Şəkli yükləmək mümkün olmadı."); }
}
