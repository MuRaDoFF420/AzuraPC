import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { documents } from "../src/features/legal/documents";
import proposals from "../src/features/legal/academic.json";
import previous from "../src/features/legal/proposals.json";
import { revisions } from "../src/features/legal/revisions";
import { displayedDocuments } from "../src/features/legal/display";
import { finalRevisionsContent } from "../src/features/legal/final-revisions-content";

// The display selector needs the real opt-in predicate, but no database.
vi.mock("@/db/connection", () => ({ db: {} }));
afterEach(() => vi.unstubAllEnvs());

test("proposals have distinct names and cannot change receipt payloads", () => {
  expect(Object.keys(proposals).sort()).toEqual(Object.keys(documents).sort());
  expect(new Set(Object.values(proposals).map(doc => doc.version)).size).toBe(4);
  for (const kind of Object.keys(documents) as (keyof typeof documents)[]) {
    expect(proposals[kind].version).not.toBe(documents[kind].version);
    expect(proposals[kind].version).toBe(previous[kind].version.replace(/-l2$/, "-l3"));
    expect(proposals[kind].title).toBe(previous[kind].title);
    expect(JSON.stringify(proposals[kind])).toContain("azurapcofficial@gmail.com");
    expect(proposals[kind].sections.every(pair => pair.length === 2 && pair.every(s => s.trim().length))).toBe(true);
  }
  expect(revisions().map(({digest})=>digest)).toEqual([
    "6a0620127413ef4cffff0b5b1f2fec928e4e2d1c7955879fbc91a6f409862cf2",
    "aef80c78ab57f4f7958145167a9d35eba547d6ac6a96836c69c9af3b8f058c46",
  ]);
  const bytes = readFileSync(new URL("../src/features/legal/proposals.json", import.meta.url));
  expect(createHash("sha256").update(bytes).digest("hex")).toBe("0ca6ffe097bace8def6d402b1da4deaa962f8d2d702d08280fff46beb39bb967");
});

import localReview from "../src/features/legal/local-review.json";
test.each([
  ["1", "test", "true", false],
  ["0", "test", "false", false],
  ["0", "production", "true", false],
  ["0", "test", "true", true],
] as const)("seal=%s environment=%s flag=%s displays matching receipt text only in guarded tests", (seal, environment, flag, enforced) => {
  vi.stubEnv("AZURAPC_MVP_SEALED", seal);
  vi.stubEnv("AZURAPC_ENV", environment);
  vi.stubEnv("LEGAL_ACCEPTANCE_ENFORCED", flag);
  // When sealed: localReview; when enforced (legal feature enabled): finalRevisionsContent; otherwise: proposals
  const expected = seal === "1" ? localReview : enforced ? finalRevisionsContent : proposals;
  expect(displayedDocuments()).toEqual(expected);
});
