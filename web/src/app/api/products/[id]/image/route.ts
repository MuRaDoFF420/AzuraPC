import { z } from "zod";
import { publicProduct } from "@/features/catalog/public-read";
import { LocalProductImageStorage } from "@/features/media/private-storage";
import { isProductImageKey, validateProductImage } from "@/features/media/validate-product-image";
import { PLACEHOLDER_VISUAL_SHA256, assertPlaceholderVisual } from "@/features/media/placeholder";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" };
const missing = () => new Response(null, { status: 404, headers });
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return missing();
  try {
    const product = await publicProduct(id);
    if (!product) return missing();
    if (product.visual_state === "placeholder" && product.image_key === null) {
      const bytes = await assertPlaceholderVisual();
      const current = await publicProduct(id);
      if (!current || current.visual_state !== "placeholder" || current.image_key !== null) return missing();
      return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/svg+xml", "Content-Length": String(bytes.length), "Content-Disposition": "inline; filename=azurapc-visual-unavailable.svg", "X-AzuraPC-Placeholder-SHA256": PLACEHOLDER_VISUAL_SHA256 } });
    }
    if (product.visual_state !== "product_image" || !isProductImageKey(product.image_key)) return missing();
    const bytes = await new LocalProductImageStorage().read(product.image_key);
    // Full decode; serve normalized raster, never potentially altered original bytes.
    const validated = await validateProductImage(bytes, "image/webp");
    const current = await publicProduct(id);
    if (!current || current.image_key !== product.image_key) return missing();
    return new Response(new Uint8Array(validated.bytes), { headers: { ...headers, "Content-Type": "image/webp", "Content-Length": String(validated.bytes.length), "Content-Disposition": "inline; filename=product.webp" } });
  } catch { return missing(); }
}
