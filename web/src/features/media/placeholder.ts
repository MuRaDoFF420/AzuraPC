import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
export { PLACEHOLDER_VISUAL_NOTICE } from "./placeholder-notice";

// Hash of the rights-owned, repository-controlled neutral SVG. Update only with
// a separately reviewed asset/provenance change.
export const PLACEHOLDER_VISUAL_SHA256 = "f22bde4e2882dd43a8484df45f4aa823697ecd1c24696dee0df365daf3a2a118";

export async function assertPlaceholderVisual() {
  const bytes = await readFile(path.join(process.cwd(), "public", "brand", "azurapc-visual-unavailable.svg"));
  if (createHash("sha256").update(bytes).digest("hex") !== PLACEHOLDER_VISUAL_SHA256) throw new Error("Placeholder visual integrity check failed");
  return bytes;
}
