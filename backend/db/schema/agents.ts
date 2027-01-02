/** Agents and their API keys. */
import { boolean, foreignKey, index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

import { epoch } from "./epoch.ts";
import { workspaces } from "./workspaces.ts";

/** An AI identity of a workspace. */
export const agents = pgTable(
  "agents",
  {
    id: text("id").primaryKey(), // ag_…
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    slug: text("slug").notNull(),
    displayName: text("display_name").notNull(),
    title: text("title").notNull().default(""),
    team: text("team").notNull().default(""),
    /** An agent of the same workspace, or null. Enforced by triggers (a foreign key would rebuild the table). */
    managerId: text("manager_id"),
    status: text("status", { enum: ["active", "suspended", "deactivated"] })
      .notNull()
      .default("active"),
    /** "" for a worker agent, "agents:write" for a manager agent. The API cannot grant it. */
    role: text("role", { enum: ["agent", "admin"] })
      .notNull()
      .default("agent"),
    permissions: text("permissions", { enum: ["", "agents:write"] })
      .notNull()
      .default(""),
    /** Whether the agent may create teams (a workspace admin switches it off per agent). */
    canCreateTeams: boolean("can_create_teams").notNull().default(true),
    /** The avatar: a shape, the animated eyes and a colour (backend/lib/shared/agent/avatar.ts). Always set; the migration filled the old agents. */
    avatarShape: text("avatar_shape").notNull().default("cloud"),
    avatarEyes: text("avatar_eyes").notNull().default("round"),
    avatarColor: text("avatar_color").notNull().default("indigo"),
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("agents_workspace_id").on(t.workspaceId, t.id),
    uniqueIndex("agents_workspace_slug").on(t.workspaceId, t.slug),
  ],
);

/** API keys of agents. Only the hash and safe metadata are stored; the key itself is shown once. */
export const apiKeys = pgTable(
  "api_keys",
  {
    id: text("id").primaryKey(), // key_…
    workspaceId: text("workspace_id").notNull(),
    agentId: text("agent_id").notNull(),
    hash: text("hash").notNull().unique(), // SHA-256 of the key, hex
    name: text("name").notNull().default(""),
    prefix: text("prefix").notNull(), // first characters of the key, to recognise it
    scopes: text("scopes").notNull(), // space-separated
    createdAt: epoch("created_at").notNull(),
    lastUsedAt: epoch("last_used_at"),
    revokedAt: epoch("revoked_at"),
  },
  (t) => [
    index("api_keys_workspace_agent").on(t.workspaceId, t.agentId),
    foreignKey({
      columns: [t.workspaceId, t.agentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
  ],
);
