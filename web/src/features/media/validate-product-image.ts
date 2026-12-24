import { randomUUID } from "node:crypto";
import sharp from "sharp";

export const IMAGE_LIMITS = Object.freeze({ bytes: 5 * 1024 * 1024, pixels: 16_000_000, dimension: 4096 });
export type ImageErrorCode = "SIZE" | "FORMAT" | "TYPE_MISMATCH" | "DIMENSIONS" | "ANIMATION" | "DECODE";
export class ProductImageError extends Error {
  constructor(public readonly code: ImageErrorCode) {
    super({ SIZE: "Şəkil ölçüsü 5 MiB həddini aşır və ya fayl boşdur.", FORMAT: "Yalnız PNG, JPEG və WebP şəkilləri qəbul edilir.", TYPE_MISMATCH: "Fayl növü şəkil məzmununa uyğun deyil.", DIMENSIONS: "Şəkil ölçüləri icazə verilən həddi aşır.", ANIMATION: "Animasiya və çoxsəhifəli şəkillər qəbul edilmir.", DECODE: "Şəkil zədələnib və ya oxuna bilmir." }[code]);
  }
}
export type ProductImageKey = `products/${string}.webp`;
export function isProductImageKey(value: unknown): value is ProductImageKey {
  return typeof value === "string" && /^products\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/.test(value);
}
function sniff(bytes: Buffer): "png" | "jpeg" | "webp" {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpeg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
  throw new ProductImageError("FORMAT");
}

/** Node-only, in-memory boundary. Never pass filenames/URLs to sharp or store original bytes.
 * Future callers must bound the HTTP stream BEFORE buffering, authenticate and limit concurrency.
 */
export async function validateProductImage(input: Uint8Array, declaredMime?: string) {
  if (!input.byteLength || input.byteLength > IMAGE_LIMITS.bytes) throw new ProductImageError("SIZE");
  const bytes = Buffer.from(input); // Own a snapshot; caller cannot mutate between validation and decode.
  const format = sniff(bytes);
  const mime = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp" }[format];
  if (declaredMime !== undefined && declaredMime.toLowerCase().trim() !== mime) throw new ProductImageError("TYPE_MISMATCH");
  try {
    const decoder = sharp(bytes, { failOn: "warning", limitInputPixels: IMAGE_LIMITS.pixels, animated: true });
    const metadata = await decoder.metadata();
    if (metadata.format !== format) throw new ProductImageError("FORMAT");
    if ((metadata.pages ?? 1) !== 1) throw new ProductImageError("ANIMATION");
    if (!metadata.width || !metadata.height || metadata.width > IMAGE_LIMITS.dimension || metadata.height > IMAGE_LIMITS.dimension || metadata.width * metadata.height > IMAGE_LIMITS.pixels) throw new ProductImageError("DIMENSIONS");
    // Fully decode and generate new raster bytes. Default sharp output strips metadata;
    // original trailing payloads and names are never returned as storable content.
    const output = await decoder.rotate().webp({ quality: 85 }).timeout({ seconds: 5 }).toBuffer({ resolveWithObject: true });
    if (output.data.length > IMAGE_LIMITS.bytes) throw new ProductImageError("SIZE");
    const key: ProductImageKey = `products/${randomUUID()}.webp`;
    return { key, bytes: output.data, mime: "image/webp" as const, width: output.info.width, height: output.info.height, size: output.data.length };
  } catch (error) {
    if (error instanceof ProductImageError) throw error;
    throw new ProductImageError("DECODE");
  }
}
