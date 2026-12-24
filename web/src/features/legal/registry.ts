import { createHash } from "node:crypto";
import { z } from "zod";
import academic from "./academic.json";
import localReview from "./local-review.json";
import { documents } from "./documents";
import proposals from "./proposals.json";
import { introduction, sections, status } from "./sections";

export const receiptKinds = ["terms", "privacy"] as const;
export type ReceiptKind = (typeof receiptKinds)[number];
export type LegalEnv = Record<string, string | undefined>;

// Operator-supplied release pins. Never choose a revision by insertion order,
// a browser-provided version, or the presence of a database row alone.
const pin = z.strictObject({
  version: z.string().max(128).regex(/^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u)
    .refine(value => !/-l[1234]$/i.test(value)),
  digest: z.string().regex(/^[0-9a-f]{64}$/),
});
const pins = z.strictObject({ terms: pin, privacy: pin, cookies: pin, "account-deletion":pin });
const text = z.string().refine(value => value.trim().length > 0);
// Same byte representation as revisions(): [status,title,introduction,sections].
const payload = z.tuple([text, text, text, z.array(z.tuple([text, text])).min(1)]);

export function approvedRegistryPins(env: LegalEnv = process.env) {
  return pins.parse(JSON.parse(env.AZURAPC_LEGAL_REGISTRY ?? "null"));
}

type Reader = {
  query(sql: string, values: (string | null)[]): Promise<{ rows: Record<string, unknown>[] }>;
};

/** Usable by the startup verifier with a pg client, without importing auth or opening a pool. */
export async function loadApprovedRegistry(client: Reader, env: LegalEnv = process.env, userId?: string) {
  const expected = approvedRegistryPins(env);
  const { rows } = await client.query(`
    SELECT d.kind, d.version, d.content, d.digest,
           EXISTS (SELECT FROM public.document_receipt r
                   WHERE r.user_id = $5 AND r.kind = d.kind AND r.version = d.version) AS received
    FROM public.document_revision d
    WHERE isfinite(d.effective_at) AND d.effective_at <= CURRENT_TIMESTAMP
      AND ((d.kind = 'terms' AND d.version = $1 AND d.digest = $2)
         OR (d.kind = 'privacy' AND d.version = $3 AND d.digest = $4)
         OR (d.kind = 'cookies' AND d.version = $6 AND d.digest = $7)
         OR (d.kind = 'account-deletion' AND d.version = $8 AND d.digest = $9))`,
  [expected.terms.version, expected.terms.digest, expected.privacy.version, expected.privacy.digest, userId ?? null,
    expected.cookies.version, expected.cookies.digest, expected["account-deletion"].version, expected["account-deletion"].digest]);

  function verify<K extends keyof typeof expected>(kind: K) {
    const { version, digest } = expected[kind];
    const row = rows.find(item => item.kind === kind);
    if (!row || row.version !== version || row.digest !== digest || typeof row.content !== "string" ||
        createHash("sha256").update(row.content, "utf8").digest("hex") !== digest) {
      throw new Error("Hüquqi sənədin versiyası və ya məzmunu təsdiqlənməyib.");
    }
    const data = payload.parse(JSON.parse(row.content));
    const [label, title, intro, entries] = data;
    if (JSON.stringify(data) !== row.content || title !== documents[kind].title ||
        label === status || intro === introduction ||
        [sections[kind], proposals[kind].sections, academic[kind].sections, localReview[kind].sections]
          .some(draft => JSON.stringify(draft) === JSON.stringify(entries))) {
      throw new Error("Hüquqi sənədin formatı düzgün deyil və ya sənəd layihədir.");
    }
    return { kind, version, digest, status: label, title, introduction: intro, sections: entries, received: row.received === true };
  }

  return { terms: verify("terms"), privacy: verify("privacy"),cookies:verify("cookies"),"account-deletion":verify("account-deletion") };
}
