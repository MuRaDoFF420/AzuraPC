import { referenceModel } from "@/features/catalog/reference-read";

export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const item = await referenceModel((await params).id);
    return item ? Response.json(item, { headers }) : Response.json({ error: "Model artıq əlçatan deyil." }, { status: 404, headers });
  } catch { return Response.json({ error: "Məlumat yoxlanıla bilmədi." }, { status: 503, headers }); }
}
