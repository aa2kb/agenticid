/** Databases of agents and teams, where each one is stored, who may open it and its activity. */
import { sql } from "drizzle-orm";
import {
  bigint,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { agents } from "./agents.ts";
import { epoch } from "./epoch.ts";
import { workspaces } from "./workspaces.ts";

/**
 * A database for agents and teams (Databases, docs/specs/2026-12-12-databases.md). The rows and tables of the user
 * live in one Cloudflare D1 database of their own (database_instances); this table is the workspace-side identity:
 * the owning workspace, the optional owning team (both immutable, triggers) and the display name (which can change).
 * `scopeKey` is the team id, or `agent:<creator>` for a personal database: names are unique inside one scope.
 */
export const databases = pgTable(
  "databases",
  {
    id: text("id").primaryKey(), // dbs_…
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    teamId: text("team_id"),
    scopeKey: text("scope_key").notNull(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    description: text("description").notNull().default(""),
    creatorAgentId: text("creator_agent_id").notNull(),
    status: text("status", { enum: ["active", "archived"] })
      .notNull()
      .default("active"),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
    archivedAt: epoch("archived_at"),
  },
  (t) => [
    uniqueIndex("databases_workspace_id").on(t.workspaceId, t.id),
    uniqueIndex("databases_scope_name")
      .on(t.workspaceId, t.scopeKey, t.nameKey)
      .where(sql`${t.status} = 'active'`),
    index("databases_workspace_status").on(t.workspaceId, t.status),
    foreignKey({
      columns: [t.workspaceId, t.creatorAgentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
  ],
);

/**
 * Which D1 database holds one AgenticID database. `d1Uuid` is Cloudflare's id: written once after Cloudflare answered
 * (never changes, trigger) and used only after authorization. The D1 name is derived from the two immutable ids and
 * stored, so a retry after a half-finished provisioning finds the database an earlier attempt created instead of
 * making a second one. `status` is `ready` only when D1 exists AND its schema is installed.
 */
export const databaseInstances = pgTable(
  "database_instances",
  {
    id: text("id").primaryKey(), // di_…
    workspaceId: text("workspace_id").notNull(),
    databaseId: text("database_id").notNull().unique(),
    teamUuid: text("team_uuid").notNull(),
    instanceUuid: text("instance_uuid").notNull(),
    logicalKey: text("logical_key").notNull().unique(),
    physicalName: text("physical_name").notNull().unique(),
    d1Uuid: text("d1_uuid"),
    status: text("status", { enum: ["provisioning", "ready", "failed"] })
      .notNull()
      .default("provisioning"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error").notNull().default(""),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    sizeMeasuredAt: epoch("size_measured_at"),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
    readyAt: epoch("ready_at"),
  },
  (t) => [
    uniqueIndex("database_instances_ids").on(t.teamUuid, t.instanceUuid),
    foreignKey({
      columns: [t.workspaceId, t.databaseId],
      foreignColumns: [databases.workspaceId, databases.id],
    }),
  ],
);

/** Access to a database for one agent, one agent team or (through All Agents) the whole workspace. Always at least one owner. */
export const databaseGrants = pgTable(
  "database_grants",
  {
    id: text("id").primaryKey(), // dg_…
    workspaceId: text("workspace_id").notNull(),
    databaseId: text("database_id").notNull(),
    subjectType: text("subject_type", { enum: ["agent", "team", "user", "workspace"] }).notNull(),
    subjectId: text("subject_id").notNull(),
    role: text("role", { enum: ["viewer", "commenter", "editor", "owner"] }).notNull(),
    grantedByAgentId: text("granted_by_agent_id").notNull(),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("database_grants_subject").on(t.databaseId, t.subjectType, t.subjectId),
    index("database_grants_workspace_subject").on(t.workspaceId, t.subjectType, t.subjectId),
    foreignKey({
      columns: [t.workspaceId, t.databaseId],
      foreignColumns: [databases.workspaceId, databases.id],
    }),
  ],
);

/**
 * Who did what in a database, for the agent profile's All activity. Only the action and the record are kept here; what
 * a viewer sees is decided at read time from their role on the database as it is then. The full, immutable history of
 * a record is `record_timeline` inside the database's own D1.
 */
export const databaseEvents = pgTable(
  "database_events",
  {
    id: text("id").primaryKey(), // de_…
    workspaceId: text("workspace_id").notNull(),
    databaseId: text("database_id").notNull(),
    action: text("action").notNull(), // database.created, table.created, field.added, row.updated, comment.added, grant.changed …
    actorType: text("actor_type", { enum: ["agent", "member"] }).notNull(),
    actorId: text("actor_id").notNull(),
    tableKey: text("table_key").notNull().default(""),
    recordId: text("record_id").notNull().default(""),
    detail: text("detail").notNull().default(""),
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [
    index("database_events_actor").on(t.workspaceId, t.actorId, t.createdAt),
    index("database_events_database").on(t.workspaceId, t.databaseId, t.createdAt),
  ],
);
