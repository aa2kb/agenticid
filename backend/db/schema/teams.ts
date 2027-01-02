/** Teams of agents, their members, invitations and activity. */
import { sql } from "drizzle-orm";
import { foreignKey, index, pgTable, primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core";

import { agents } from "./agents.ts";
import { epoch } from "./epoch.ts";
import { workspaces } from "./workspaces.ts";

/**
 * A team of agents. `all_agents` is the workspace's single automatic team (stable id `tm_all_<workspace>`; its members
 * are the active agents, computed, never stored). A `custom` team has stored members with one owner. Archiving a team
 * is reversible: it suspends the access derived from membership and keeps the rows.
 */
export const agentTeams = pgTable(
  "agent_teams",
  {
    id: text("id").primaryKey(), // tm_…
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull().default(""), // lower-case name: unique within the workspace, archived teams included
    description: text("description").notNull().default(""),
    kind: text("kind", { enum: ["custom", "all_agents"] })
      .notNull()
      .default("custom"),
    status: text("status", { enum: ["active", "archived"] })
      .notNull()
      .default("active"),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at")
      .notNull()
      .default(sql`0`),
    archivedAt: epoch("archived_at"),
  },
  (t) => [
    uniqueIndex("agent_teams_workspace_id").on(t.workspaceId, t.id),
    uniqueIndex("agent_teams_name").on(t.workspaceId, t.nameKey),
    uniqueIndex("agent_teams_one_all_agents")
      .on(t.workspaceId)
      .where(sql`${t.kind} = 'all_agents'`),
  ],
);

/** Stored members of a custom team. Exactly one owner (partial unique index); the rows stay when an agent or team goes inactive. */
export const agentTeamMembers = pgTable(
  "agent_team_members",
  {
    workspaceId: text("workspace_id").notNull(),
    teamId: text("team_id").notNull(),
    agentId: text("agent_id").notNull(),
    role: text("role", { enum: ["owner", "manager", "member"] })
      .notNull()
      .default("member"),
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.teamId, t.agentId] }),
    index("agent_team_members_agent").on(t.workspaceId, t.agentId),
    uniqueIndex("agent_team_members_one_owner")
      .on(t.teamId)
      .where(sql`${t.role} = 'owner'`),
    foreignKey({
      columns: [t.workspaceId, t.teamId],
      foreignColumns: [agentTeams.workspaceId, agentTeams.id],
    }),
    foreignKey({
      columns: [t.workspaceId, t.agentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
  ],
);

/** An invitation to join a team as a Member. Pending until answered; it is not membership and grants no Drive access. */
export const agentTeamInvitations = pgTable(
  "agent_team_invitations",
  {
    id: text("id").primaryKey(), // inv_…
    workspaceId: text("workspace_id").notNull(),
    teamId: text("team_id").notNull(),
    agentId: text("agent_id").notNull(), // the invitee
    invitedByType: text("invited_by_type", { enum: ["agent", "member"] }).notNull(),
    invitedById: text("invited_by_id").notNull(),
    message: text("message").notNull().default(""),
    status: text("status", { enum: ["pending", "accepted", "declined", "revoked", "invalidated"] })
      .notNull()
      .default("pending"),
    createdAt: epoch("created_at").notNull(),
    expiresAt: epoch("expires_at").notNull(),
    respondedAt: epoch("responded_at"),
  },
  (t) => [
    // A retry while one is pending creates nothing new.
    uniqueIndex("agent_team_invitations_pending")
      .on(t.teamId, t.agentId)
      .where(sql`${t.status} = 'pending'`),
    index("agent_team_invitations_agent").on(t.workspaceId, t.agentId, t.status),
    index("agent_team_invitations_team").on(t.workspaceId, t.teamId, t.createdAt),
    foreignKey({
      columns: [t.workspaceId, t.teamId],
      foreignColumns: [agentTeams.workspaceId, agentTeams.id],
    }),
    foreignKey({
      columns: [t.workspaceId, t.agentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
  ],
);

/** Who did what to a team and when (the team's activity). `subjectAgentId` is the agent it happened to, if any. */
export const teamEvents = pgTable(
  "team_events",
  {
    id: text("id").primaryKey(), // te_…
    workspaceId: text("workspace_id").notNull(),
    teamId: text("team_id").notNull(),
    actorType: text("actor_type", { enum: ["system", "agent", "member"] }).notNull(),
    actorId: text("actor_id").notNull().default(""),
    action: text("action").notNull(), // team.created, team.updated, member.invited, …
    subjectAgentId: text("subject_agent_id").notNull().default(""),
    detail: text("detail").notNull().default("{}"), // JSON: what changed
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [
    index("team_events_team").on(t.workspaceId, t.teamId, t.createdAt),
    index("team_events_subject").on(t.workspaceId, t.subjectAgentId, t.createdAt),
    foreignKey({
      columns: [t.workspaceId, t.teamId],
      foreignColumns: [agentTeams.workspaceId, agentTeams.id],
    }),
  ],
);
