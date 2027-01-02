/** A customer's workspace, its address and branding, its log of every write, and the waiting list. */
import { boolean, index, pgTable, text } from "drizzle-orm/pg-core";

import { epoch } from "./epoch.ts";

/** One customer company. */
export const workspaces = pgTable(
  "workspaces",
  {
    id: text("id").primaryKey(), // ws_…
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    clerkOrgId: text("clerk_org_id").unique(), // org_…: whose members see this workspace in the console
    mailDomain: text("mail_domain").notNull(), // Shared mail domain, lower-case (custom domains in M5)
    status: text("status", { enum: ["active", "suspended"] })
      .notNull()
      .default("active"),
    /**
     * The workspace team UUID of Drive storage: server-owned, never shown, never changed (a trigger refuses it).
     * Null only until the first Drive use (or the migration) fills it; slug, name and URLs can change freely.
     */
    teamUuid: text("team_uuid").unique(),
    createdAt: epoch("created_at").notNull(),
    /** users.id of who created it in the console, else null. At most WORKSPACE_LIMIT per person. */
    createdByUserId: text("created_by_user_id"),
  },
  (t) => [index("workspaces_created_by").on(t.createdByUserId)],
);

/** Never recycle a former mail suffix. The change trigger serializes renames with address creation. */
export const workspaceAddressChanges = pgTable(
  "workspace_address_changes",
  {
    previous: text("previous").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    slug: text("slug").notNull(),
    changedAt: epoch("changed_at").notNull(),
  },
  (t) => [index("workspace_changes_by_time").on(t.workspaceId, t.changedAt)],
);

/** Append-only deployment reservations, including names already in DNS. */
export const workspaceReservations = pgTable("workspace_reservations", {
  slug: text("slug").primaryKey(),
});

/** The logo payload stays out of settings reads. Its random URL changes on replacement. */
export const workspaceBranding = pgTable("workspace_branding", {
  workspaceId: text("workspace_id")
    .primaryKey()
    .references(() => workspaces.id),
  customColors: boolean("custom_colors").notNull().default(false),
  publicHeader: boolean("public_header").notNull().default(true),
  accent: text("accent").notNull().default("#2563eb"),
  headerBackground: text("header_background").notNull().default("#18181b"),
  headerText: text("header_text").notNull().default("#ffffff"),
  logoToken: text("logo_token").unique(),
  logo: text("logo"),
  revision: text("revision").notNull(),
});

/** Every write, per workspace. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: text("id").primaryKey(), // au_…
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    actorType: text("actor_type", { enum: ["system", "agent", "member"] }).notNull(),
    actorId: text("actor_id").notNull().default(""),
    action: text("action").notNull(), // e.g. message.received
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [index("audit_log_workspace_created").on(t.workspaceId, t.createdAt)],
);

/** The waiting list: people who asked for access on /request-access. One row per email; asking again only updates it. */
export const accessRequests = pgTable("access_requests", {
  id: text("id").primaryKey(), // ar_…
  email: text("email").notNull().unique(), // lower-case
  name: text("name").notNull().default(""),
  company: text("company").notNull().default(""),
  note: text("note").notNull().default(""),
  createdAt: epoch("created_at").notNull(),
  updatedAt: epoch("updated_at").notNull(),
});
