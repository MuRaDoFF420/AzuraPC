import { expect, test } from "vitest";
import sharp from "sharp";
import { IMAGE_LIMITS, isProductImageKey, validateProductImage } from "../src/features/media/validate-product-image";

const raster = () => sharp({ create: { width: 16, height: 12, channels: 3, background: "white" } });
test.each(["png", "jpeg", "webp"] as const)("decodes actual %s and normalizes to new WebP", async format => {
  const input = await raster().toFormat(format).toBuffer();
  const result = await validateProductImage(input, `image/${format}`);
  expect(isProductImageKey(result.key)).toBe(true);
  expect(result).toMatchObject({ mime: "image/webp", width: 16, height: 12, size: result.bytes.length });
  expect((await sharp(result.bytes).metadata()).format).toBe("webp");
  expect((await validateProductImage(input)).key).not.toBe(result.key);
});
test("rejects spoofed MIME, SVG/HTML/scripts, GIF and truncated headers", async () => {
  for (const text of ['<svg onload="alert(1)"/>', '<html>payload</html>', 'GIF89a', '/etc/passwd', 'https://example.invalid/image.png']) {
    await expect(validateProductImage(Buffer.from(text), "image/png")).rejects.toMatchObject({ code: "FORMAT" });
  }
  const input = await raster().png().toBuffer();
  await expect(validateProductImage(input, "image/jpeg")).rejects.toMatchObject({ code: "TYPE_MISMATCH" });
  await expect(validateProductImage(input.subarray(0, 30))).rejects.toMatchObject({ code: "DECODE" });
});
test("rejects empty/oversized and over-dimension images", async () => {
  await expect(validateProductImage(Buffer.alloc(0))).rejects.toMatchObject({ code: "SIZE" });
  await expect(validateProductImage(Buffer.alloc(IMAGE_LIMITS.bytes + 1))).rejects.toMatchObject({ code: "SIZE" });
  const wide = await sharp({ create: { width: 4097, height: 1, channels: 3, background: "white" } }).png().toBuffer();
  await expect(validateProductImage(wide)).rejects.toMatchObject({ code: "DIMENSIONS" });
});
test("strips metadata and trailing payload rather than returning original upload", async () => {
  const input = await raster().withExif({ IFD0: { Artist: "PRIVATE-METADATA" } }).jpeg().toBuffer();
  const result = await validateProductImage(Buffer.concat([input, Buffer.from('<script>TRAILING-PAYLOAD</script>')]));
  expect(result.bytes.includes(Buffer.from("TRAILING-PAYLOAD"))).toBe(false);
  expect((await sharp(result.bytes).metadata()).exif).toBeUndefined();
});
test("storage keys reject traversal, URLs, alternate extensions and encoded separators", () => {
  for (const key of ["../products/x.webp", "products/../../x.webp", "products/%2e%2e/x.webp", "C:\\tmp\\x.webp", "https://example.com/x.webp", "products/a.svg", "products/a.webp", "products/a.webp\0"]) expect(isProductImageKey(key)).toBe(false);
});

test("rejects animated WebP instead of silently accepting its first frame", async () => {
  const frames = Buffer.concat([Buffer.alloc(12, 0), Buffer.alloc(12, 255)]);
  const animated = await sharp(frames, { raw: { width: 2, height: 4, channels: 3, pageHeight: 2 } }).webp({ loop: 0, delay: [100, 100] }).toBuffer();
  expect((await sharp(animated, { animated: true }).metadata()).pages).toBe(2);
  await expect(validateProductImage(animated)).rejects.toMatchObject({ code: "ANIMATION" });
});
