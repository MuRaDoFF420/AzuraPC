import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import academic from "../src/features/legal/academic.json";
import { documents, type DocumentKey } from "../src/features/legal/documents";
import {
  FINAL_STATUS,
  finalDocuments,
  finalRevisions,
} from "../src/features/legal/final-revisions";
import localReview from "../src/features/legal/local-review.json";
import proposals from "../src/features/legal/proposals.json";
import { approvedRegistryPins, loadApprovedRegistry } from "../src/features/legal/registry";
import { sections as l1Sections } from "../src/features/legal/sections";

const ACTIVATION_DATE = "2026-12-28";

test("final legal revisions satisfy registry schema, immutability, and activation-date parameterization", async () => {
  const bundle = finalRevisions(ACTIVATION_DATE);
  const laterBundle = finalRevisions("2027-01-05", "2027-01-05T09:30:00+04:00");

  expect(Object.isFrozen(finalDocuments)).toBe(true);
  expect(Object.isFrozen(bundle)).toBe(true);
  expect(Object.isFrozen(bundle.revisions)).toBe(true);
  expect(Object.isFrozen(bundle.pins)).toBe(true);

  expect(bundle.revisions).toHaveLength(4);
  expect(bundle.effectiveAt).toBe(`${ACTIVATION_DATE}T00:00:00+04:00`);
  expect(laterBundle.effectiveAt).toBe("2027-01-05T09:30:00+04:00");
  expect(bundle.pins.terms.version).toBe(`şərtlər-${ACTIVATION_DATE}-v1`);
  expect(laterBundle.pins.terms.version).toBe("şərtlər-2027-01-05-v1");
  expect(bundle.pins.terms.digest).not.toBe(laterBundle.pins.terms.digest);

  const parsedPins = approvedRegistryPins({
    AZURAPC_LEGAL_REGISTRY: JSON.stringify(bundle.pins),
  });
  expect(parsedPins).toEqual(bundle.pins);

  for (const rev of bundle.revisions) {
    expect(Object.isFrozen(rev)).toBe(true);
    expect(rev.status).toBe(FINAL_STATUS);
    expect(rev.title).toBe(documents[rev.kind].title);
    expect(rev.introduction).toContain(ACTIVATION_DATE);
    expect(rev.version.length).toBeGreaterThanOrEqual(1);
    expect(rev.version.length).toBeLessThanOrEqual(128);
    expect(rev.version).not.toMatch(/-l[1-4]$/i);
    expect(Number.isFinite(Date.parse(rev.effectiveAt))).toBe(true);
    expect(rev.digest).toBe(createHash("sha256").update(rev.content, "utf8").digest("hex"));
    expect(JSON.stringify(JSON.parse(rev.content))).toBe(rev.content);

    const headings = rev.sections.map(([heading]) => heading);
    expect(new Set(headings).size).toBe(headings.length);
    for (const [heading, body] of rev.sections) {
      expect(heading.trim().length).toBeGreaterThan(0);
      expect(body.trim().length).toBeGreaterThan(0);
      const paragraphs = body.split("\n\n");
      expect(new Set(paragraphs).size).toBe(paragraphs.length);
    }

    for (const draftSections of [
      l1Sections[rev.kind],
      proposals[rev.kind].sections,
      academic[rev.kind].sections,
      localReview[rev.kind].sections,
    ]) {
      expect(JSON.stringify(rev.sections)).not.toBe(JSON.stringify(draftSections));
    }
  }

  expect(finalDocuments["account-deletion"].title).toBe("Hesabın silinməsi və məlumatların saxlanması");

  const loaded = await loadApprovedRegistry(
    {
      async query(_sql, values) {
        expect(values[4]).toBe("customer-1");
        return {
          rows: bundle.revisions.map((rev) => ({
            kind: rev.kind,
            version: rev.version,
            content: rev.content,
            digest: rev.digest,
            received: rev.kind === "terms",
          })),
        };
      },
    },
    { AZURAPC_LEGAL_REGISTRY: JSON.stringify(bundle.pins) },
    "customer-1",
  );

  expect(loaded.terms.received).toBe(true);
  expect(loaded.privacy.received).toBe(false);
  expect(loaded.cookies.title).toBe("Kuki siyasəti");
  expect(loaded["account-deletion"].title).toBe("Hesabın silinməsi və məlumatların saxlanması");

  await expect(
    loadApprovedRegistry(
      {
        async query() {
          return {
            rows: bundle.revisions.map((rev) => ({
              kind: rev.kind,
              version: rev.version,
              content: rev.kind === "cookies" ? `${rev.content} ` : rev.content,
              digest: rev.digest,
              received: false,
            })),
          };
        },
      },
      { AZURAPC_LEGAL_REGISTRY: JSON.stringify(bundle.pins) },
    ),
  ).rejects.toThrow("Hüquqi sənədin versiyası və ya məzmunu təsdiqlənməyib.");
});

test("invalid activation dates and effective timestamps are rejected", () => {
  expect(() => finalRevisions("")).toThrow();
  expect(() => finalRevisions("2026-02-29")).toThrow();
  expect(() => finalRevisions("2026-12-21-l4")).toThrow();
  expect(() => finalRevisions("2026-12-21", "not-a-timestamp")).toThrow();
});

test("finalized Azerbaijani texts encode all owner-approved decisions with zero draft markers", () => {
  const bundle = finalRevisions(ACTIVATION_DATE);
  const byKind = Object.fromEntries(
    bundle.revisions.map((rev) => [rev.kind, JSON.stringify(rev)]),
  ) as Record<DocumentKey, string>;
  const allText = Object.values(byKind).join("\n");

  expect(allText).not.toMatch(/hüquqi baxış|təsdiq gözləyir|qüvvəyə minməyib|təsdiqlənməmiş hədəf|dərcdən əvvəl/i);

  expect(byKind.terms).toContain("qeyri-kommersiya akademik layihə");
  expect(byKind.terms).toContain("Əlicabbar Muradov, Fərid İsmayılov, Rəşad İsgəndərov və Şahmar Babayev");
  expect(byKind.terms).toContain("Qarabağ Universiteti, MRM24");
  expect(byKind.terms).toContain("azurapcofficial@gmail.com");
  expect(byKind.terms).toContain("18 yaş və yuxarı");
  expect(byKind.terms).toContain("hesab yaratmadan kataloqa baxa");

  expect(byKind.privacy).toContain("Qarabağ Universiteti, MRM24");
  expect(byKind.privacy).toContain("18 yaş və yuxarı");
  expect(byKind.privacy).toContain("məqsədyönlü hüquqi əsaslarla");
  expect(byKind.privacy).toContain("Google OAuth");
  expect(byKind.privacy).toContain("Gmail");
  expect(byKind.privacy).toContain("digər ölkələrdə və ya beynəlxalq infrastrukturda");
  expect(byKind.privacy).toContain("satmır");
  expect(byKind.privacy).toContain("reklam və ya analitika izləməsi aparmır");
  expect(byKind.privacy).toContain("müstəqil şəkildə qeydə alınır");
  expect(byKind.privacy).toContain("15 iş günü");
  expect(byKind.privacy).toContain("30 günədək");

  expect(byKind.cookies).toContain("7 gün");
  expect(byKind.cookies).toContain("reklam və analitika kukilərindən istifadə etmir");
  expect(byKind.cookies).toContain("azurapc.pending-lines");
  expect(byKind.cookies).toContain("azurapc.theme");

  expect(byKind["account-deletion"]).toContain("Hesabın silinməsi və məlumatların saxlanması");
  expect(byKind["account-deletion"]).toContain("15 iş günü");
  expect(byKind["account-deletion"]).toContain("30 günədək");
  expect(byKind["account-deletion"]).toContain("silinənədək saxlanılır");
  expect(byKind["account-deletion"]).toContain("7 gün");
  expect(byKind["account-deletion"]).toContain("15 dəqiqə");
  expect(byKind["account-deletion"]).toContain("180 gün");
  expect(byKind["account-deletion"]).toContain("365 günədək");
  expect(byKind["account-deletion"]).toContain("ən çox 30 gün");
  expect(byKind["account-deletion"]).toContain("sənədləşdirilmiş saxlanma məhdudlaşdırmaları");
  expect(byKind["account-deletion"]).toContain("avtomatik fiziki silinmə mexanizmi barədə təsdiqlənməmiş zəmanət yaratmır");
});
