-- Saved layouts, stillstats#131: each user's layouts kept under a name they type, outside any
-- channel and apart from the preferences, so "Reset preferences" leaves them. A row cascades from
-- its user, so "Delete me" removes it, and only its user reads or writes it (ADR 0002). A name is
-- unique among the user's own regardless of case. The new table needs no fill: migrate-cli forces
-- row-level security on it, and 0001's default privileges grant it to app_web.
CREATE TABLE "saved_layouts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"layout" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "saved_layouts_name" CHECK (char_length("saved_layouts"."name") between 1 and 50 and "saved_layouts"."name" = btrim("saved_layouts"."name")),
	CONSTRAINT "saved_layouts_layout" CHECK (jsonb_typeof("saved_layouts"."layout") = 'object')
);
--> statement-breakpoint
ALTER TABLE "saved_layouts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "saved_layouts" ADD CONSTRAINT "saved_layouts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "saved_layouts_user_id_name_idx" ON "saved_layouts" USING btree ("user_id",lower("name"));--> statement-breakpoint
CREATE POLICY "saved_layouts_web" ON "saved_layouts" AS PERMISSIVE FOR ALL TO "app_web" USING ((nullif(current_setting('app.scope', true), '') = 'user' and "saved_layouts"."user_id" = nullif(current_setting('app.user_id', true), ''))) WITH CHECK ((nullif(current_setting('app.scope', true), '') = 'user' and "saved_layouts"."user_id" = nullif(current_setting('app.user_id', true), '')));