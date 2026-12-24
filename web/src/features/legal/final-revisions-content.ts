// Final legal revisions content derived from final-revisions.json
// This provides the approved final content in the same format as proposals.json

import finalRevisionsJson from "./final-revisions.json";

type FinalSection = readonly [string, string];

export const finalRevisionsContent: Record<
  "terms" | "privacy" | "cookies" | "account-deletion",
  { readonly title: string; readonly version: string; readonly sections: readonly FinalSection[] }
> = {
  terms: {
    title: finalRevisionsJson.revisions.find((r) => r.kind === "terms")!.title,
    version: finalRevisionsJson.revisions.find((r) => r.kind === "terms")!.version,
    sections: finalRevisionsJson.revisions.find((r) => r.kind === "terms")!.sections as unknown as readonly FinalSection[],
  },
  privacy: {
    title: finalRevisionsJson.revisions.find((r) => r.kind === "privacy")!.title,
    version: finalRevisionsJson.revisions.find((r) => r.kind === "privacy")!.version,
    sections: finalRevisionsJson.revisions.find((r) => r.kind === "privacy")!.sections as unknown as readonly FinalSection[],
  },
  cookies: {
    title: finalRevisionsJson.revisions.find((r) => r.kind === "cookies")!.title,
    version: finalRevisionsJson.revisions.find((r) => r.kind === "cookies")!.version,
    sections: finalRevisionsJson.revisions.find((r) => r.kind === "cookies")!.sections as unknown as readonly FinalSection[],
  },
  "account-deletion": {
    title: finalRevisionsJson.revisions.find((r) => r.kind === "account-deletion")!.title,
    version: finalRevisionsJson.revisions.find((r) => r.kind === "account-deletion")!.version,
    sections: finalRevisionsJson.revisions.find((r) => r.kind === "account-deletion")!.sections as unknown as readonly FinalSection[],
  },
};