CREATE SCHEMA "catalog";
--> statement-breakpoint
CREATE TYPE "catalog"."category" AS ENUM('cpu', 'gpu', 'motherboard', 'ram', 'storage', 'psu', 'case', 'cooling', 'accessory');--> statement-breakpoint
CREATE TYPE "catalog"."review_status" AS ENUM('pending_review', 'verified', 'rejected', 'revoked');--> statement-breakpoint
CREATE TABLE "catalog"."candidate" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" "catalog"."category" NOT NULL,
	"manufacturer" text NOT NULL,
	"model" text NOT NULL,
	"part_number" text,
	"specifications" jsonb NOT NULL,
	"source_url" text,
	"provenance" text NOT NULL,
	"intake_method" text NOT NULL,
	"submitted_by" text NOT NULL,
	"status" "catalog"."review_status" DEFAULT 'pending_review' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog"."canonical_component" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"candidate_id" uuid NOT NULL,
	"category" "catalog"."category" NOT NULL,
	"manufacturer" text NOT NULL,
	"model" text NOT NULL,
	"part_number" text,
	"specifications" jsonb NOT NULL,
	"source_url" text NOT NULL,
	"provenance" text NOT NULL,
	"status" "catalog"."review_status" DEFAULT 'verified' NOT NULL,
	"verified_at" timestamp with time zone NOT NULL,
	"verified_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canonical_component_candidate_id_unique" UNIQUE("candidate_id")
);
--> statement-breakpoint
CREATE TABLE "catalog"."review_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"candidate_id" uuid NOT NULL,
	"canonical_id" uuid,
	"decision" "catalog"."review_status" NOT NULL,
	"reviewer" text NOT NULL,
	"database_actor" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog"."store_product" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"canonical_id" uuid NOT NULL,
	"price_qepik" integer,
	"stock_quantity" integer DEFAULT 0 NOT NULL,
	"availability" text DEFAULT 'unavailable' NOT NULL,
	"image_key" text,
	"publication_status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_product_canonical_id_unique" UNIQUE("canonical_id"),
	CONSTRAINT "price_nonnegative" CHECK ("catalog"."store_product"."price_qepik" >= 0),
	CONSTRAINT "stock_nonnegative" CHECK ("catalog"."store_product"."stock_quantity" >= 0)
);
--> statement-breakpoint
ALTER TABLE "catalog"."canonical_component" ADD CONSTRAINT "canonical_component_candidate_id_candidate_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "catalog"."candidate"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."review_event" ADD CONSTRAINT "review_event_candidate_id_candidate_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "catalog"."candidate"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."review_event" ADD CONSTRAINT "review_event_canonical_id_canonical_component_id_fk" FOREIGN KEY ("canonical_id") REFERENCES "catalog"."canonical_component"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."store_product" ADD CONSTRAINT "store_product_canonical_id_canonical_component_id_fk" FOREIGN KEY ("canonical_id") REFERENCES "catalog"."canonical_component"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "canonical_model_identity" ON "catalog"."canonical_component" USING btree (lower(btrim("manufacturer")),"category",lower(btrim("model")));--> statement-breakpoint
CREATE UNIQUE INDEX "canonical_part_identity" ON "catalog"."canonical_component" USING btree (lower(btrim("manufacturer")),lower(btrim("part_number"))) WHERE "catalog"."canonical_component"."part_number" IS NOT NULL;