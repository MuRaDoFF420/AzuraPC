import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { existsSync, lstatSync } from "node:fs";
import { join } from "node:path";

export default function nextConfig(phase: string): NextConfig {
  const sealed = existsSync(join(__dirname, ".mvp-release"));
  if (sealed && process.env.AZURA_DISPOSABLE_BUILD) {
    throw new Error("MVP releases use their own private .next directory.");
  }
  // Both historical launch paths share a parent that Next can clean recursively.
  // Treat the entire tree as immutable once either release has been built.
  if (phase === PHASE_PRODUCTION_BUILD) {
    for (const dir of [".next", ".next/disposable"]) {
      const root = join(__dirname, dir);
      if (existsSync(root) && (lstatSync(root).isSymbolicLink() || existsSync(join(root, "BUILD_ID")))) {
        throw new Error("Existing release tree protected. Build in a fresh isolated source copy.");
      }
    }
  }

  return {
    // Inlined at compile time, independent of the operator's runtime flags.
    env: { AZURAPC_MVP_SEALED: sealed ? "1" : "0" },
    distDir: process.env.AZURA_DISPOSABLE_BUILD === "1" ? ".next/disposable" : ".next",
    reactStrictMode: true,
    poweredByHeader: false,
  };
}
