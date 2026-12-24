import { z } from "zod";
import type { Build, BuildItem } from "./model";
import { selectedItems } from "./model";

export const selections = z.array(z.strictObject({
  id: z.uuid(), selectionType: z.enum(["offer", "reference"]), quantity: z.number().int().min(1).max(64),
})).min(1).max(64).refine(lines => new Set(lines.map(x => x.id)).size === lines.length);
export type Selection = z.infer<typeof selections>[number];
export type SelectionIssue = Selection & { reason: string };
export function selectionOf(build: Build): Selection[] {
  return selectedItems(build).map(({product, quantity}) => ({id: product.id, selectionType: product.selectionType ?? "offer", quantity}));
}
export function groupItems(items: BuildItem[]): Build {
  const build: Build = {};
  for (const line of items) (build[line.product.category] ??= []).push(line);
  return build;
}
