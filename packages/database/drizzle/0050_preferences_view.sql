ALTER TABLE "preferences" ADD COLUMN "view" text;--> statement-breakpoint
ALTER TABLE "preferences" ADD CONSTRAINT "preferences_view" CHECK ("preferences"."view" in ('everything', 'revenue'));