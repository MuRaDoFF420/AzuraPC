import { NextRequest, NextResponse } from "next/server";
import { hardwareCategories, type HardwareCategory } from "@/features/catalog/specifications";
import { builderProducts } from "@/features/pc-builder/public-read";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const category = request.nextUrl.searchParams.get("category") ?? "cpu";
  const page = Number(request.nextUrl.searchParams.get("page") ?? 1);
  const headers = { "Cache-Control": "no-store" };
  if (!hardwareCategories.includes(category as HardwareCategory) || !Number.isInteger(page) || page < 1 || page > 8334) {
    return NextResponse.json({ error: "Kateqoriya və ya səhifə yanlışdır." }, { status: 400, headers });
  }
  try { return NextResponse.json(await builderProducts(category as HardwareCategory, page), { headers }); }
  catch { return NextResponse.json({ error: "Kataloq yüklənmədi. Yenidən cəhd edin." }, { status: 503, headers }); }
}
