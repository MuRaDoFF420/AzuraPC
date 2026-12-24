import { z } from "zod";
import { hardwareCategories, parseIntake } from "./specifications";

// A host allowlist is a routing aid, never proof of a model or a reuse license.
export const manufacturerSources = {
  Intel: ["www.intel.com"], AMD: ["www.amd.com"], NVIDIA: ["www.nvidia.com"],
  ASUS: ["www.asus.com", "rog.asus.com"], MSI: ["www.msi.com"], Gigabyte: ["www.gigabyte.com"],
  ASRock: ["www.asrock.com"], Kingston: ["www.kingston.com"], Corsair: ["www.corsair.com"],
  "G.Skill": ["www.gskill.com"], Crucial: ["www.crucial.com"], Samsung: ["semiconductor.samsung.com", "www.samsung.com"],
  "Western Digital": ["www.westerndigital.com"], Seagate: ["www.seagate.com"], Seasonic: ["seasonic.com"],
  "be quiet!": ["www.bequiet.com"], "Cooler Master": ["www.coolermaster.com"], Noctua: ["noctua.at"], DeepCool: ["www.deepcool.com"],
} as const;
export type Manufacturer = keyof typeof manufacturerSources;
const text = z.string().trim().min(1).max(200);
export const discoveryInput = z.strictObject({
  manufacturer: text,
  category: z.enum(hardwareCategories), model: text, partNumber: text.nullable(), family: text.nullable(),
  sourceUrl: z.url().max(2000), sourceType: z.enum(["product_page", "specification_document"]),
  observedOn: z.iso.date().refine(value => value <= new Date().toISOString().slice(0, 10)),
  notes: z.string().trim().min(10).max(1200),
  specifications: z.record(z.string(), z.unknown()),
  evidence: z.record(z.string(), z.strictObject({
    state: z.enum(["manufacturer_confirmed", "missing", "conflicting", "needs_review"]),
    locator: z.string().trim().min(1).max(160),
  })),
  identityChecked: z.literal(true),
});

export function parseDiscovery(input: unknown) {
  const value = discoveryInput.parse(input);
  const url = new URL(value.sourceUrl);
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.search ||
    /[\s\\]/.test(value.sourceUrl) || url.pathname === "/" ||
    (value.manufacturer in manufacturerSources && !(manufacturerSources[value.manufacturer as Manufacturer] as readonly string[]).includes(url.hostname))) {
    throw new Error("İstehsalçının dəqiq məhsul səhifəsinə aid HTTPS ünvanını daxil edin.");
  }
  for (const [key, fact] of Object.entries(value.specifications)) {
    const evidence = value.evidence[key];
    if (!evidence || (fact !== null && evidence.state !== "manufacturer_confirmed")) {
      throw new Error("Hər məlum dəyərə istehsalçı sübutu əlavə edin; qeyri-müəyyən dəyərləri null saxlayın.");
    }
  }
  if (Object.keys(value.evidence).some(key => !(key in value.specifications))) throw new Error("Sübut açarları texniki sahələrlə uyğun olmalıdır.");
  const provenance = JSON.stringify({ version: 1, sourceType: value.sourceType, observedOn: value.observedOn,
    family: value.family, notes: value.notes, evidence: value.evidence, collection: "manual_evidence_link", rights: "not_granted_by_url", identityChecked: true });
  return parseIntake({ manufacturer: value.manufacturer, category: value.category, model: value.model,
    partNumber: value.partNumber, specifications: value.specifications, sourceUrl: url.href, provenance });
}
