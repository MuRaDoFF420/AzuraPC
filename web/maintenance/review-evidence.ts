import { z } from "zod";
import { rightsResolution } from "./review-protocol";
import { referenceLabels } from "../src/features/catalog/reference-labels";
import { categories } from "../src/features/catalog/categories";

export type Candidate = {
  id: string; category: string; manufacturer: string; model: string; part_number: string | null;
  specifications: Record<string, unknown>; source_url: string | null; provenance: string;
  status: string; created_at: string; identityConflict: boolean; history: unknown[];
};
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => typeof value === "string" ? value : "";
const display = (value: unknown): string => value === null ? "Naməlum" :
  typeof value === "boolean" ? value ? "Bəli" : "Xeyr" : Array.isArray(value) ? value.map(display).join(", ") : String(value);
export function safeHttps(value: unknown): value is string {
  try { const url = new URL(text(value)); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; }
}
export function snapshot(candidate: Candidate) {
  return {
    id: candidate.id, category: candidate.category, manufacturer: candidate.manufacturer, model: candidate.model,
    part_number: candidate.part_number, specifications: candidate.specifications, source_url: candidate.source_url,
    provenance: candidate.provenance, status: candidate.status,
  };
}
export function evidenceFor(candidate: Candidate, now = new Date()) {
  let provenance: Record<string, unknown> = {};
  try { provenance = object(JSON.parse(candidate.provenance)); } catch { /* Legacy text stays visible. */ }
  const license = object(provenance.license);
  const notes = text(provenance.notes) || candidate.provenance;
  const source = object(provenance.source);
  const evidence = object(provenance.evidence);
  const blockers: string[] = [];
  const exceptions: string[] = [];
  if (!safeHttps(candidate.source_url)) blockers.push("Dəqiq HTTPS istehsalçı mənbəsi yoxdur.");
  if (provenance.identityChecked !== true) blockers.push("Dəqiq model kimliyinin sübutu qeydə alınmayıb.");
  if (candidate.identityConflict && candidate.status === "pending_review") blockers.push("Kanonik kataloqda model və ya hissə nömrəsi ziddiyyəti var.");
  const observedOn = text(provenance.observedOn);
  if (!z.iso.date().safeParse(observedOn).success || observedOn > now.toISOString().slice(0, 10))
    blockers.push("Orijinal müşahidə tarixi yoxdur və ya etibarsızdır.");
  const facts = Object.entries(candidate.specifications).map(([key, value]) => {
    const label = referenceLabels[key] ?? key;
    const record = object(evidence[key]);
    if (value !== null && (record.state !== "manufacturer_confirmed" || !text(record.locator).trim()))
      blockers.push(`${label}: məlum dəyər üçün istehsalçı sübutu çatışmır.`);
    if (value === null) exceptions.push(`${label}: məlumat naməlumdur.`);
    return { key, label, value, displayValue: display(value), state: text(record.state) || "missing", locator: text(record.locator) };
  });
  if (!facts.some(fact => fact.value !== null)) blockers.push("Təsdiqlənəcək məlum texniki fakt yoxdur.");
  for (const [key, record] of Object.entries(evidence)) {
    if (["conflicting", "needs_review"].includes(text(object(record).state)))
      blockers.push(`${referenceLabels[key] ?? key}: mənbə ziddiyyəti və ya açıq yoxlama tələbi var.`);
    if (!(key in candidate.specifications)) blockers.push(`${referenceLabels[key] ?? key}: sübut texniki sahə ilə uyğun gəlmir.`);
  }
  if (["conflicting", "restricted"].includes(text(license.status)) || ["conflicting", "restricted"].includes(text(provenance.rights)))
    blockers.push("İstifadə hüququ ziddiyyətli və ya məhdud kimi qeydə alınıb. Düzəldilmiş sübutla yeni namizəd təqdim edin.");
  const structuredRights = rightsResolution.safeParse(
    ["missing", "ambiguous", "needs_review", "conflicting", "restricted"].includes(text(license.status)) ? null :
      { basis: license.basis, evidenceUrl: license.evidenceUrl, attribution: license.attribution });
  const urls = [...new Set((JSON.stringify(provenance) + " " + JSON.stringify(candidate.specifications)).match(/https:\/\/[^\s"<>\\]+/g) ?? [])].filter(safeHttps);
  const revisions = urls.map(url => url.match(/^https:\/\/github\.com\/buildcores\/buildcores-open-db\/(?:blob|tree)\/([a-f0-9]{7,40})(?:\/|$)/)?.[1]).filter((value): value is string => !!value);
  if (revisions.some(a => revisions.some(b => !a.startsWith(b) && !b.startsWith(a))))
    blockers.push("Qeydə alınmış fakt mənbəyinin reviziyaları ziddiyyətlidir.");
  const revision = text(source.revision) || text(provenance.sourceRevision) || urls.map(url => url.match(/\/(?:blob|tree)\/([a-f0-9]{40})(?:\/|$)/i)?.[1]).find(Boolean) || "";
  const licenseIdentity = text(license.identity) || notes.match(/\b(?:ODC-By 1\.0|CC-BY(?:-SA)?[- ]\d\.\d|MIT|Apache-2\.0)\b/i)?.[0] || "";
  // Exact, lossless adapter for the existing pinned intake records. This extracts
  // recorded statements, not permission or a legal verdict. No inferred attribution.
  const attribution = text(candidate.specifications.summaryAz);
  const legacyRights = rightsResolution.safeParse(
    Object.keys(license).length === 0 && notes.includes("Fakt mənbəyi (ODC-By 1.0):") &&
    /https:\/\/github\.com\/buildcores\/buildcores-open-db\/blob\/[a-f0-9]{40}\//.test(notes) &&
    attribution.includes("Mənbə: BuildCores OpenDB https://github.com/buildcores/buildcores-open-db/") &&
    attribution.includes("ODC-By 1.0 https://opendatacommons.org/licenses/by/1-0/")
      ? { basis: notes, evidenceUrl: "https://opendatacommons.org/licenses/by/1-0/", attribution } : null);
  const recordedRights = structuredRights.success ? structuredRights.data : legacyRights.success ? legacyRights.data : null;
  const known = facts.filter(fact => fact.value !== null && fact.state === "manufacturer_confirmed" && fact.locator.trim());
  return {
    sourceName: text(source.name) || (safeHttps(candidate.source_url) ? new URL(candidate.source_url).hostname : ""),
    sourceUrl: candidate.source_url, revision, licenseIdentity, licenseEvidence: license, notes, references: urls,
    attribution: text(license.attribution) || attribution,
    rightsEvidenceUrl: recordedRights?.evidenceUrl ?? text(license.evidenceUrl),
    rightsBasis: recordedRights?.basis ?? text(license.basis),
    rightsOrigin: structuredRights.success ? "recorded_metadata" : legacyRights.success ? "recorded_legacy_text" : "not_assessed",
    observedOn: observedOn || null, serverTime: now.toISOString(),
    elapsedDays: z.iso.date().safeParse(observedOn).success ? Math.floor((now.getTime() - Date.parse(observedOn)) / 86400000) : null,
    facts, blockers, exceptions, recordedRights,
    rightsWarning: recordedRights ? "Qeydə alınmış istifadə əsası hüquqi yoxlama deyil. Mənbəni, lisenziya və aidetmə şərtlərini şəxsən qiymətləndirin." : "İstifadə əsası, sübut ünvanı və aidetmə qeydi tam deyil və ya birmənalı deyil. Təsdiq üçün aşağıda mənbəyə əsaslanan həll yazın.",
    // A factual digest of stored, evidence-linked values; never an assertion of personal review.
    summary: `${candidate.manufacturer} ${candidate.model}; ${categories.find(category => category.id === candidate.category)?.name ?? candidate.category}; ${candidate.part_number ?? "hissə nömrəsi qeyd edilməyib"}. ` +
      known.map(fact => `${fact.label}: ${fact.displayValue}`).join("; "),
  };
}
export function prepareReview(candidate: Candidate, decision: "verified" | "rejected", note: string, resolution?: z.infer<typeof rightsResolution>) {
  const evidence = evidenceFor(candidate);
  if (candidate.status !== "pending_review") throw new Error("Bu namizəd üzrə qərar artıq verilib.");
  if (decision === "rejected" && note.trim().length < 20) throw new Error("Mənalı rədd səbəbi tələb olunur (ən azı 20 simvol).");
  const rights = resolution ?? evidence.recordedRights;
  if (decision === "verified") {
    if (evidence.blockers.length) throw new Error(evidence.blockers.join(" "));
    if (!rights) throw new Error(evidence.rightsWarning);
    if (evidence.exceptions.length && note.trim().length < 20) throw new Error("Naməlum dəyərlərin istisna kimi qəbulunu qeyddə izah edin (ən azı 20 simvol).");
  }
  return { snapshot: snapshot(candidate), note, summary: evidence.summary, rights, rightsOrigin: resolution ? "reviewer_resolution" : evidence.rightsOrigin };
}
