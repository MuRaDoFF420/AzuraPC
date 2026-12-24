import { referenceModels, referenceQuery } from "@/features/catalog/reference-read";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const input = referenceQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  const headers = { "Cache-Control": "no-store" };
  if (!input.success) return Response.json({ error: "Axtarış parametrləri düzgün deyil." }, { status: 400, headers });
  try { return Response.json(await referenceModels(input.data), { headers }); }
  catch { return Response.json({ error: "Komponent kataloqu hazırda əlçatan deyil." }, { status: 503, headers }); }
}
