import { z } from "zod";
import { authorizeAdmin } from "@/lib/session";
import { parseDiscovery } from "@/features/catalog/discovery";
import { submitCatalogIntake } from "@/features/catalog/intake";
import { readCandidates } from "@/features/catalog/candidate-read";
import { databaseCode } from "@/features/catalog/draft-service";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const reply = (status: number, error: string) => Response.json({ error }, { status, headers });
export async function POST(request: Request) {
  const access = await authorizeAdmin(request.headers);
  if (access.status !== 200) return reply(access.status, "Administrator girişi tələb olunur.");
  const origin = new URL(process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3000").origin;
  if (request.headers.get("origin") !== origin || request.headers.get("sec-fetch-site") === "cross-site") return reply(403, "Sorğunun mənbəyi qəbul edilmir.");
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" || request.headers.has("content-encoding")) return reply(415, "JSON məlumatı tələb olunur.");
  if (Number(request.headers.get("content-length")) > 32768) return reply(413, "Məlumat həcmi həddi aşır.");
  const reader = request.body?.getReader();
  if (!reader) return reply(422, "Məlumat tələb olunur.");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const body = await Promise.race([
      (async () => {
        let size = 0; const chunks: Uint8Array[] = [];
        while (true) {
          const next = await reader.read();
          if (next.done) break;
          size += next.value.byteLength;
          if (size > 32768) throw new RangeError();
          chunks.push(next.value);
        }
        return Buffer.concat(chunks).toString("utf8");
      })(),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new RangeError()), 10000); }),
    ]);
    let value;
    try { value = parseDiscovery(JSON.parse(body)); }
    catch (error) { return reply(422, error instanceof z.ZodError || error instanceof SyntaxError ? "Model, tarix, texniki sahələr və sübutları yoxlayın." : (error as Error).message); }
    // Fail closed until the reviewed migration/read capability is activated.
    const ready = await readCandidates(request.headers, null, null, 0);
    if (ready.status !== 200) return reply(ready.status, "Namizəd xidməti aktiv deyil. Migrasiya təsdiqi tələb olunur.");
    const result = await submitCatalogIntake(request.headers, value, "manual");
    if (result.status !== 201) return reply(result.status, "Administrator girişi tələb olunur.");
    return Response.json({ id: result.id, status: "pending_review" }, { status: 201, headers });
  } catch (error) {
    if (error instanceof RangeError) return reply(413, "Məlumat həcmi və ya oxuma müddəti həddi aşıldı.");
    if (databaseCode(error) === "23505") return reply(409, "Bu model və ya part nömrəsi artıq mövcuddur. Namizəd siyahısını və kanonik kataloqu yoxlayın.");
    return reply(503, "Saxlanma nəticəsi təsdiqlənmədi. Təkrar göndərməzdən əvvəl namizəd siyahısını yoxlayın.");
  } finally { clearTimeout(timer); void reader.cancel().catch(() => {}); }
}
