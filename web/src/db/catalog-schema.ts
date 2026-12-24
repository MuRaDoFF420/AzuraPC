import { sql } from "drizzle-orm";
import { check, integer, jsonb, pgSchema, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { HardwareCategory } from "@/features/catalog/specifications";

export const catalogSchema = pgSchema("catalog");
export const category = catalogSchema.enum("category", ["cpu", "gpu", "motherboard", "ram", "storage", "psu", "case", "cooling", "accessory"]);
export const reviewStatus = catalogSchema.enum("review_status", ["pending_review", "verified", "rejected", "revoked"]);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const candidate = catalogSchema.table("candidate", {
  id: uuid("id").primaryKey().defaultRandom(),
  category: category("category").notNull(), manufacturer: text("manufacturer").notNull(), model: text("model").notNull(),
  partNumber: text("part_number"), specifications: jsonb("specifications").$type<Record<string, unknown>>().notNull(),
  sourceUrl: text("source_url"), provenance: text("provenance").notNull(),
  intakeMethod: text("intake_method").notNull(), submittedBy: text("submitted_by").notNull(),
  status: reviewStatus("status").notNull().default("pending_review"),
  createdAt: createdAt(), updatedAt: updatedAt(),
});
export const canonicalComponent = catalogSchema.table("canonical_component", {
  id: uuid("id").primaryKey().defaultRandom(),
  candidateId: uuid("candidate_id").notNull().unique().references(() => candidate.id),
  category: category("category").notNull(), manufacturer: text("manufacturer").notNull(), model: text("model").notNull(),
  partNumber: text("part_number"), specifications: jsonb("specifications").$type<Record<string, unknown>>().notNull(),
  sourceUrl: text("source_url").notNull(), provenance: text("provenance").notNull(),
  status: reviewStatus("status").notNull().default("verified"), verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull(),
  verifiedBy: text("verified_by").notNull(), createdAt: createdAt(), updatedAt: updatedAt(),
}, table => [
  uniqueIndex("canonical_model_identity").on(sql`lower(btrim(${table.manufacturer}))`, table.category, sql`lower(btrim(${table.model}))`),
  uniqueIndex("canonical_part_identity").on(sql`lower(btrim(${table.manufacturer}))`, sql`lower(btrim(${table.partNumber}))`).where(sql`${table.partNumber} IS NOT NULL`),
]);
export const reviewEvent = catalogSchema.table("review_event", {
  id: uuid("id").primaryKey().defaultRandom(), candidateId: uuid("candidate_id").notNull().references(() => candidate.id),
  canonicalId: uuid("canonical_id").references(() => canonicalComponent.id), decision: reviewStatus("decision").notNull(),
  reviewer: text("reviewer").notNull(), databaseActor: text("database_actor").notNull(), reason: text("reason").notNull(), createdAt: createdAt(),
});
export const storeProduct = catalogSchema.table("store_product", {
  id: uuid("id").primaryKey().defaultRandom(), canonicalId: uuid("canonical_id").notNull().unique().references(() => canonicalComponent.id),
  priceQepik: integer("price_qepik"), stockQuantity: integer("stock_quantity").notNull().default(0),
  availability: text("availability").notNull().default("unavailable"), imageKey: text("image_key"), visualState: text("visual_state").notNull().default("unavailable"),
  publicationStatus: text("publication_status").notNull().default("draft"), createdAt: createdAt(), updatedAt: updatedAt(),
}, table => [check("price_nonnegative", sql`${table.priceQepik} >= 0`), check("stock_nonnegative", sql`${table.stockQuantity} >= 0`)]);

export type CanonicalCategory = HardwareCategory;
