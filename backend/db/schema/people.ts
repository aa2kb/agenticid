/** People who sign in, and what Clerk last said about them, their organizations and memberships. */
import { sql } from "drizzle-orm";
import { boolean, index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

import { epoch } from "./epoch.ts";

/** People who signed in with Clerk (linked by clerk_user_id, kept in step with the session claims). */
export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(), // us_…
    clerkUserId: text("clerk_user_id").unique(),
    email: text("email").notNull(), // lower-case
    banned: boolean("banned").notNull().default(false),
    locked: boolean("locked").notNull().default(false),
    clerkUpdatedAt: epoch("clerk_updated_at"),
    deletedAt: epoch("deleted_at"),
    invalidBefore: epoch("invalid_before"),
    firstName: text("first_name").notNull().default(""),
    lastName: text("last_name").notNull().default(""),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("users_email_live")
      .on(t.email)
      .where(sql`${t.deletedAt} is null`),
  ],
);

export type User = typeof users.$inferSelect;

// Organization and membership events can precede either the workspace transaction or a first login.
// Keep the provider IDs independent of our workspace slugs and historical grants.
export const clerkOrganizations = pgTable("clerk_organizations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  clerkUpdatedAt: epoch("clerk_updated_at").notNull(),
  deletedAt: epoch("deleted_at"),
});

export const clerkMemberships = pgTable(
  "clerk_memberships",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    clerkUserId: text("clerk_user_id").notNull(),
    role: text("role").notNull(),
    clerkUpdatedAt: epoch("clerk_updated_at").notNull(),
    deletedAt: epoch("deleted_at"),
  },
  (t) => [
    index("members_by_org").on(t.orgId, t.clerkUserId),
    index("members_by_user").on(t.clerkUserId, t.orgId),
  ],
);

export const clerkDirectory = pgTable("clerk_directory", {
  instanceId: text("instance_id").primaryKey(),
  receivedAt: epoch("received_at"),
  reconciledAt: epoch("reconciled_at"),
});
