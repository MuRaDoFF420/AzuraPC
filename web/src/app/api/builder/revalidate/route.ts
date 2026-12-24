import { z } from "zod";
import { selections } from "@/features/pc-builder/selection";
import { resolveSelection } from "@/features/pc-builder/resolve";
const input = z.union([selections, z.strictObject({lines: selections})]);
export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const raw = await request.text();
  if (raw.length > 12000) return Response.json({ error: "Sorğu həddi aşıldı." }, { status: 413, headers });
  let parsed;
  try { parsed = input.safeParse(JSON.parse(raw)); } catch { return Response.json({ error: "Sorğu yanlışdır." }, { status: 400, headers }); }
  if (!parsed.success) return Response.json({ error: "Sorğu yanlışdır." }, { status: 400, headers });
  try {
    const legacy = Array.isArray(parsed.data);
    const review = await resolveSelection(Array.isArray(parsed.data) ? parsed.data : parsed.data.lines);
    return Response.json(legacy ? {items: review.items} : review, { headers });
  } catch { return Response.json({ error: "Seçimlər yoxlanıla bilmədi." }, { status: 503, headers }); }
}
