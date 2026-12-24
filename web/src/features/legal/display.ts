import { legalAcceptanceEnabled } from "./acceptance";
import proposals from "./academic.json";
import localReview from "./local-review.json";
import { finalRevisionsContent } from "./final-revisions-content";

// The opt-in test registry hashes the original l1 payloads. Never present
// an unregistered proposal as the text covered by those receipts.
export function displayedDocuments() {
  if (process.env.AZURAPC_MVP_SEALED==="1") return localReview;
  return legalAcceptanceEnabled() ? finalRevisionsContent : proposals;
}
