import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { PLACEHOLDER_VISUAL_SHA256, assertPlaceholderVisual } from "@/features/media/placeholder";

test("approved neutral placeholder is a pinned local asset, not product media", async () => {
  const bytes = await assertPlaceholderVisual();
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(PLACEHOLDER_VISUAL_SHA256);
  expect((await readFile("public/brand/azurapc-visual-unavailable.svg", "utf8"))).toContain("NÜMAYİŞ VİZUALI");
});
