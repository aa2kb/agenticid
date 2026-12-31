CREATE TABLE "clerk_directory" (
	"instance_id" text PRIMARY KEY NOT NULL,
	"received_at" bigint,
	"reconciled_at" bigint
);
--> statement-breakpoint
CREATE TABLE "clerk_memberships" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"clerk_user_id" text NOT NULL,
	"role" text NOT NULL,
	"clerk_updated_at" bigint NOT NULL,
	"deleted_at" bigint
);
--> statement-breakpoint
CREATE TABLE "clerk_organizations" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"clerk_updated_at" bigint NOT NULL,
	"deleted_at" bigint
);
--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_email_unique";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "banned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "locked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "clerk_updated_at" bigint;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "deleted_at" bigint;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "invalid_before" bigint;--> statement-breakpoint
CREATE INDEX "members_by_org" ON "clerk_memberships" USING btree ("org_id","clerk_user_id");--> statement-breakpoint
CREATE INDEX "members_by_user" ON "clerk_memberships" USING btree ("clerk_user_id","org_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_live" ON "users" USING btree ("email") WHERE "users"."deleted_at" is null;