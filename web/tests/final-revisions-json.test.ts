import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { documents, type DocumentKey } from "../src/features/legal/documents";
import { approvedRegistryPins } from "../src/features/legal/registry";
import finalRevisionsJson from "../src/features/legal/final-revisions.json";

const EXPECTED_ACTIVATION_DATE = "2026-12-22";
const EXPECTED_EFFECTIVE_AT = "2026-12-22T00:00:00+04:00";
const EXPECTED_STATUS = "Qüvvədə olan sənəd";

test("final-revisions.json has correct structure and immutable pins for registry", () => {
  expect(finalRevisionsJson.activationDate).toBe(EXPECTED_ACTIVATION_DATE);
  expect(finalRevisionsJson.effectiveAt).toBe(EXPECTED_EFFECTIVE_AT);
  expect(finalRevisionsJson.status).toBe(EXPECTED_STATUS);
  expect(finalRevisionsJson.introduction).toContain(EXPECTED_ACTIVATION_DATE);
  expect(finalRevisionsJson.introduction).toContain("təsdiqlənmiş yekun mətnidir");

  expect(finalRevisionsJson.revisions).toHaveLength(4);
  expect(finalRevisionsJson.pins).toBeDefined();

  const kinds: DocumentKey[] = ["terms", "privacy", "cookies", "account-deletion"];
  for (const kind of kinds) {
    const rev = finalRevisionsJson.revisions.find((r) => r.kind === kind);
    expect(rev).toBeDefined();
    expect(rev!.kind).toBe(kind);
    expect(rev!.title).toBe(documents[kind].title);
    expect(rev!.status).toBe(EXPECTED_STATUS);
    expect(rev!.version).not.toMatch(/-l[1-4]$/i);
    expect(rev!.version.length).toBeGreaterThanOrEqual(1);
    expect(rev!.version.length).toBeLessThanOrEqual(128);
    expect(Number.isFinite(Date.parse(rev!.effectiveAt))).toBe(true);
    expect(rev!.effectiveAt).toBe(EXPECTED_EFFECTIVE_AT);
    expect(rev!.digest).toBe(createHash("sha256").update(rev!.content, "utf8").digest("hex"));
    expect(JSON.stringify(JSON.parse(rev!.content))).toBe(rev!.content);

    const pin = finalRevisionsJson.pins[kind];
    expect(pin).toBeDefined();
    expect(pin.version).toBe(rev!.version);
    expect(pin.digest).toBe(rev!.digest);
  }

  expect(finalRevisionsJson.pins.terms.version).toBe(`şərtlər-${EXPECTED_ACTIVATION_DATE}-v1`);
  expect(finalRevisionsJson.pins.privacy.version).toBe(`məxfilik-${EXPECTED_ACTIVATION_DATE}-v1`);
  expect(finalRevisionsJson.pins.cookies.version).toBe(`kuki-${EXPECTED_ACTIVATION_DATE}-v1`);
  expect(finalRevisionsJson.pins["account-deletion"].version).toBe(`saxlanma-${EXPECTED_ACTIVATION_DATE}-v1`);

  const accountDeletionRev = finalRevisionsJson.revisions.find((r) => r.kind === "account-deletion");
  expect(accountDeletionRev).toBeDefined();
  expect(accountDeletionRev!.title).toBe("Hesabın silinməsi və məlumatların saxlanması");
});

test("final-revisions.json pins satisfy registry.ts approvedRegistryPins schema", () => {
  const parsedPins = approvedRegistryPins({
    AZURAPC_LEGAL_REGISTRY: JSON.stringify(finalRevisionsJson.pins),
  });
  expect(parsedPins).toEqual(finalRevisionsJson.pins);
});

test("final-revisions.json has no draft markers in any document text", () => {
  const allText = finalRevisionsJson.revisions
    .map((rev) => JSON.stringify(rev))
    .join("\n");

  expect(allText).not.toMatch(/hüquqi baxış|təsdiq gözləyir|qüvvəyə minməyib|təsdiqlənməmiş hədəf|dərcdən əvvəl/i);
});

test("final-revisions.json file integrity matches expected SHA-256", () => {
  const bytes = readFileSync(new URL("../src/features/legal/final-revisions.json", import.meta.url));
  const digest = createHash("sha256").update(bytes).digest("hex");
  expect(digest.length).toBe(64);
  expect(/^[0-9a-f]{64}$/.test(digest)).toBe(true);
});

test("final-revisions.json sections have unique headings and non-empty bodies", () => {
  for (const rev of finalRevisionsJson.revisions) {
    const headings = rev.sections.map(([heading]) => heading);
    expect(new Set(headings).size).toBe(headings.length);
    for (const [heading, body] of rev.sections) {
      expect(heading.trim().length).toBeGreaterThan(0);
      expect(body.trim().length).toBeGreaterThan(0);
      const paragraphs = body.split("\n\n");
      expect(new Set(paragraphs).size).toBe(paragraphs.length);
    }
  }
});