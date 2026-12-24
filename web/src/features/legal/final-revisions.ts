import { createHash } from "node:crypto";
import { documents, type DocumentKey } from "./documents";
import finalData from "./final.json";

export const FINAL_STATUS = "Qüvvədə olan sənəd";

const VERSION_PREFIX: Record<DocumentKey, string> = {
  terms: "şərtlər",
  privacy: "məxfilik",
  cookies: "kuki",
  "account-deletion": "saxlanma",
};

const DOCUMENT_KINDS: readonly DocumentKey[] = ["terms", "privacy", "cookies", "account-deletion"];

type FinalSection = readonly [string, string];

export type FinalDocumentDefinition = {
  readonly title: string;
  readonly sections: readonly FinalSection[];
};

export type FinalRevisionRecord = {
  readonly kind: DocumentKey;
  readonly version: string;
  readonly content: string;
  readonly digest: string;
  readonly effectiveAt: string;
  readonly status: string;
  readonly title: string;
  readonly introduction: string;
  readonly sections: readonly FinalSection[];
};

export type FinalRegistryPin = {
  readonly version: string;
  readonly digest: string;
};

export type FinalRegistryPins = Record<DocumentKey, FinalRegistryPin>;

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const entry of Object.values(value as Record<string, unknown>)) {
      deepFreeze(entry);
    }
  }
  return value;
}

function defineDocument(kind: DocumentKey): FinalDocumentDefinition {
  const entry = finalData[kind];
  if (entry.title !== documents[kind].title) {
    throw new Error(`Yekun hüquqi sənəd başlığı uyğun deyil: ${kind}`);
  }
  return {
    title: entry.title,
    sections: entry.sections.map(([heading, body]) => [heading, body] as const),
  };
}

export const finalDocuments: Record<DocumentKey, FinalDocumentDefinition> = deepFreeze({
  terms: defineDocument("terms"),
  privacy: defineDocument("privacy"),
  cookies: defineDocument("cookies"),
  "account-deletion": defineDocument("account-deletion"),
});

export function assertValidActivationDate(activationDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(activationDate)) {
    throw new Error("Aktivləşdirmə tarixi YYYY-MM-DD formatında olmalıdır.");
  }
  const [year, month, day] = activationDate.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
    throw new Error("Aktivləşdirmə tarixi etibarlı təqvim tarixi deyil.");
  }
  return activationDate;
}

export function assertValidEffectiveAt(effectiveAt: string) {
  if (!effectiveAt.trim() || !Number.isFinite(Date.parse(effectiveAt))) {
    throw new Error("Qüvvəyə minmə vaxtı etibarlı tarix-saat deyil.");
  }
  return effectiveAt;
}

export function finalIntroduction(activationDate: string) {
  const date = assertValidActivationDate(activationDate);
  return `Qüvvəyə minmə tarixi: ${date}. Bu sənəd AzuraPC layihəsinin təsdiqlənmiş yekun mətnidir.`;
}

export function finalVersion(kind: DocumentKey, activationDate: string) {
  const date = assertValidActivationDate(activationDate);
  return `${VERSION_PREFIX[kind]}-${date}-v1`;
}

export function finalRevisions(activationDate: string, effectiveAt?: string) {
  const date = assertValidActivationDate(activationDate);
  const effective = assertValidEffectiveAt(effectiveAt ?? `${date}T00:00:00+04:00`);
  const introduction = finalIntroduction(date);

  function build(kind: DocumentKey): FinalRevisionRecord {
    const doc = finalDocuments[kind];
    const version = finalVersion(kind, date);
    const content = JSON.stringify([FINAL_STATUS, doc.title, introduction, doc.sections]);
    const digest = createHash("sha256").update(content, "utf8").digest("hex");
    return {
      kind,
      version,
      content,
      digest,
      effectiveAt: effective,
      status: FINAL_STATUS,
      title: doc.title,
      introduction,
      sections: doc.sections,
    };
  }

  const byKind = {
    terms: build("terms"),
    privacy: build("privacy"),
    cookies: build("cookies"),
    "account-deletion": build("account-deletion"),
  };

  const revisions: readonly FinalRevisionRecord[] = DOCUMENT_KINDS.map((kind) => byKind[kind]);
  const pins: FinalRegistryPins = {
    terms: { version: byKind.terms.version, digest: byKind.terms.digest },
    privacy: { version: byKind.privacy.version, digest: byKind.privacy.digest },
    cookies: { version: byKind.cookies.version, digest: byKind.cookies.digest },
    "account-deletion": {
      version: byKind["account-deletion"].version,
      digest: byKind["account-deletion"].digest,
    },
  };

  return deepFreeze({
    activationDate: date,
    effectiveAt: effective,
    status: FINAL_STATUS,
    introduction,
    revisions,
    pins,
  });
}
