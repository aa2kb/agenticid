/**
 * Database schema (PostgreSQL via Drizzle, read through `db` from "void/db"). Single source of truth:
 * after a change run `pnpm run db:generate` and commit the migration in db/migrations (applied by `void deploy`).
 * Times are epoch milliseconds. Clerk owns sign-in, email and names; the users row is ours (link app data to users.id).
 * Isolation: every customer table carries workspace_id, and child rows reference (workspace_id, parent id),
 * so a row can never point into another workspace.
 */
import { sql } from "drizzle-orm";
import {
  jsonb,
  bigint,
  boolean,
  customType,
  foreignKey,
  index,
  integer,
  primaryKey,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/** Keep the public millisecond contract, including cursors and search source timestamps. */
const epoch = customType<{ data: Date; driverData: string }>({
  dataType: () => "bigint",
  toDriver: (value) => String(value.getTime()),
  fromDriver: (value) => new Date(Number(value)),
});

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

export type User = typeof users.$inferSelect;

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

/** The address lookup for inbound mail: address → workspace, agent. */
export const mailboxes = pgTable(
  "mailboxes",
  {
    id: text("id").primaryKey(), // mb_…
    workspaceId: text("workspace_id").notNull(),
    agentId: text("agent_id").notNull(),
    address: text("address").notNull().unique(), // lower-case
    status: text("status", { enum: ["active", "disabled", "pending"] })
      .notNull()
      .default("active"),
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("mailboxes_workspace_id").on(t.workspaceId, t.id),
    foreignKey({
      columns: [t.workspaceId, t.agentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
  ],
);

/** Metadata of a received mail; the raw message is in R2 under raw_key. */
export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(), // msg_…
    workspaceId: text("workspace_id").notNull(),
    agentId: text("agent_id").notNull(),
    mailboxId: text("mailbox_id").notNull(),
    envelopeFrom: text("envelope_from").notNull(),
    envelopeTo: text("envelope_to").notNull(),
    fromAddress: text("from_address").notNull(),
    fromName: text("from_name").notNull().default(""),
    subject: text("subject").notNull().default(""),
    snippet: text("snippet").notNull().default(""),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    rawKey: text("raw_key").notNull().unique(),
    messageIdHeader: text("message_id_header").notNull().default(""),
    inReplyTo: text("in_reply_to").notNull().default(""),
    authResults: text("auth_results").notNull().default(""),
    attachmentCount: integer("attachment_count").notNull().default(0),
    // `in` is received mail; `out` is mail the agent sent through the API (received_at is then the send time).
    direction: text("direction", { enum: ["in", "out"] })
      .notNull()
      .default("in"),
    threadId: text("thread_id").notNull().default(""), // the id of the first message of the conversation
    toJson: text("to_json").notNull().default("[]"), // [{ address, name }]
    ccJson: text("cc_json").notNull().default("[]"),
    referencesHeader: text("references_header").notNull().default(""),
    providerMessageId: text("provider_message_id").notNull().default(""), // ids the sender's provider returned, space-separated
    receivedAt: epoch("received_at").notNull(),
    readAt: epoch("read_at"),
  },
  (t) => [
    uniqueIndex("messages_workspace_id").on(t.workspaceId, t.id),
    index("messages_workspace_agent_received").on(t.workspaceId, t.agentId, t.receivedAt),
    index("messages_workspace_agent_thread").on(t.workspaceId, t.agentId, t.threadId),
    foreignKey({
      columns: [t.workspaceId, t.agentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
    foreignKey({
      columns: [t.workspaceId, t.mailboxId],
      foreignColumns: [mailboxes.workspaceId, mailboxes.id],
    }),
  ],
);

export const attachments = pgTable(
  "attachments",
  {
    id: text("id").primaryKey(), // att_…
    workspaceId: text("workspace_id").notNull(),
    messageId: text("message_id").notNull(),
    filename: text("filename").notNull().default(""),
    contentType: text("content_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    r2Key: text("r2_key").notNull().unique(),
  },
  (t) => [
    index("attachments_workspace_message").on(t.workspaceId, t.messageId),
    foreignKey({
      columns: [t.workspaceId, t.messageId],
      foreignColumns: [messages.workspaceId, messages.id],
    }),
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

/**
 * A drive: an agent's private My Drive or a Shared Drive. `ownerAgentId` is the single owner (for a private drive,
 * the agent itself). The name is display metadata and can change; storage never depends on it (drive_buckets).
 */
export const drives = pgTable(
  "drives",
  {
    id: text("id").primaryKey(), // drv_…
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    kind: text("kind", { enum: ["private", "shared"] }).notNull(),
    name: text("name").notNull(),
    ownerAgentId: text("owner_agent_id").notNull(),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("drives_workspace_id").on(t.workspaceId, t.id),
    uniqueIndex("drives_private_per_agent")
      .on(t.workspaceId, t.ownerAgentId)
      .where(sql`${t.kind} = 'private'`),
    index("drives_workspace_owner").on(t.workspaceId, t.ownerAgentId),
    foreignKey({
      columns: [t.workspaceId, t.ownerAgentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
  ],
);

/**
 * Which private R2 bucket holds a drive. Both ids are generated by the server; the physical name is derived from them
 * once and stored. None of these columns changes after the row exists (triggers), whatever happens to names and URLs.
 */
export const driveBuckets = pgTable(
  "drive_buckets",
  {
    id: text("id").primaryKey(), // db_…
    workspaceId: text("workspace_id").notNull(),
    driveId: text("drive_id").notNull().unique(),
    teamUuid: text("team_uuid").notNull(),
    bucketUuid: text("bucket_uuid").notNull(),
    logicalKey: text("logical_key").notNull().unique(), // <team_uuid>_<bucket_uuid>
    physicalName: text("physical_name").notNull().unique(), // R2-compatible encoding of the same two ids
    status: text("status", { enum: ["provisioning", "ready", "failed"] })
      .notNull()
      .default("provisioning"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error").notNull().default(""),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
    readyAt: epoch("ready_at"),
  },
  (t) => [
    uniqueIndex("drive_buckets_ids").on(t.teamUuid, t.bucketUuid),
    foreignKey({
      columns: [t.workspaceId, t.driveId],
      foreignColumns: [drives.workspaceId, drives.id],
    }),
  ],
);

/** Folders and files of a drive. Names and structure live here; the bytes are in the drive's bucket under objectKey. */
export const driveNodes = pgTable(
  "drive_nodes",
  {
    id: text("id").primaryKey(), // nd_…
    workspaceId: text("workspace_id").notNull(),
    driveId: text("drive_id").notNull(),
    parentId: text("parent_id").notNull().default(""), // "" = the drive's root
    kind: text("kind", { enum: ["folder", "file"] }).notNull(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(), // lower-case name: unique within a folder
    contentType: text("content_type").notNull().default(""),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull().default(0),
    objectKey: text("object_key").notNull().default(""), // nodes/<id> for a file, never derived from a name
    createdByAgentId: text("created_by_agent_id").notNull(),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("drive_nodes_drive_id").on(t.driveId, t.id),
    uniqueIndex("drive_nodes_folder_name").on(t.driveId, t.parentId, t.nameKey),
    foreignKey({
      columns: [t.workspaceId, t.driveId],
      foreignColumns: [drives.workspaceId, drives.id],
    }),
  ],
);

/** The manifest outlives its node so the next sweep can delete the private R2 copies. */
export const searchPdfs = pgTable(
  "search_pdfs",
  {
    nodeId: text("node_id").primaryKey(),
    workspaceId: text("workspace_id").notNull(),
    driveId: text("drive_id").notNull(),
    status: text("status", { enum: ["working", "ready", "failed"] }).notNull(),
    ranges: jsonb("ranges").$type<{ first: number; last: number }[]>().notNull(),
    attempts: integer("attempts").notNull(),
    updatedAt: epoch("updated_at").notNull(),
  },
  (t) => [
    index("search_pdfs_drive").on(t.workspaceId, t.driveId),
    foreignKey({
      columns: [t.workspaceId, t.driveId],
      foreignColumns: [drives.workspaceId, drives.id],
    }),
  ],
);

/** Access to a Shared Drive for one agent or one agent team. The owner is never a row here. */
export const driveGrants = pgTable(
  "drive_grants",
  {
    id: text("id").primaryKey(), // gr_…
    workspaceId: text("workspace_id").notNull(),
    driveId: text("drive_id").notNull(),
    subjectType: text("subject_type", { enum: ["agent", "team"] }).notNull(),
    subjectId: text("subject_id").notNull(), // ag_… or tm_…
    role: text("role", { enum: ["viewer", "editor"] }).notNull(),
    grantedByAgentId: text("granted_by_agent_id").notNull(),
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("drive_grants_subject").on(t.driveId, t.subjectType, t.subjectId),
    index("drive_grants_workspace_subject").on(t.workspaceId, t.subjectType, t.subjectId),
    foreignKey({
      columns: [t.workspaceId, t.driveId],
      foreignColumns: [drives.workspaceId, drives.id],
    }),
  ],
);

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

/**
 * An event on one agent's personal calendar. The owner is the organizer. Times are instants (epoch ms); `endsAt` is
 * exclusive. An all-day event covers whole days of the calendar's time zone (Asia/Dubai): midnight to midnight, the
 * last day included. A repeating event is stored once and expanded by whoever shows it.
 */
export const calendarEvents = pgTable(
  "calendar_events",
  {
    id: text("id").primaryKey(), // ce_…
    workspaceId: text("workspace_id").notNull(),
    ownerAgentId: text("owner_agent_id").notNull(),
    title: text("title").notNull(),
    notes: text("notes").notNull().default(""),
    location: text("location").notNull().default(""),
    allDay: boolean("all_day").notNull().default(false),
    startsAt: epoch("starts_at").notNull(),
    endsAt: epoch("ends_at").notNull(),
    repeat: text("repeat", { enum: ["none", "daily", "weekly", "monthly"] })
      .notNull()
      .default("none"),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("calendar_events_workspace_id").on(t.workspaceId, t.id),
    index("calendar_events_owner").on(t.workspaceId, t.ownerAgentId, t.startsAt),
    foreignKey({
      columns: [t.workspaceId, t.ownerAgentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
  ],
);

/**
 * A guest of an event. `agentId` is set when the address is an agent of the workspace: that agent sees the event as an
 * invitation and answers it. Any other address is invited by email from the organizer's mailbox: its answer link is `rsvpToken`, and `delivery` is `emailed` once the mail was accepted, `failed` when it was refused or Email Service was unavailable.
 */
export const calendarGuests = pgTable(
  "calendar_guests",
  {
    id: text("id").primaryKey(), // cg_…
    workspaceId: text("workspace_id").notNull(),
    eventId: text("event_id").notNull(),
    email: text("email").notNull(), // lower-case
    agentId: text("agent_id"),
    response: text("response", { enum: ["needs_response", "accepted", "tentative", "declined"] })
      .notNull()
      .default("needs_response"),
    delivery: text("delivery", { enum: ["agent", "emailed", "not_sent", "failed"] })
      .notNull()
      .default("not_sent"),
    /** The secret of this guest's answer link (outside addresses only). It opens this one event and nothing else. */
    rsvpToken: text("rsvp_token"),
    invitedAt: epoch("invited_at").notNull(),
    respondedAt: epoch("responded_at"),
  },
  (t) => [
    uniqueIndex("calendar_guests_event_email").on(t.eventId, t.email),
    uniqueIndex("calendar_guests_rsvp_token").on(t.rsvpToken),
    index("calendar_guests_agent").on(t.workspaceId, t.agentId, t.response),
    foreignKey({
      columns: [t.workspaceId, t.eventId],
      foreignColumns: [calendarEvents.workspaceId, calendarEvents.id],
    }),
  ],
);

/** A to-do list: personal (`teamId` empty, owned by `ownerAgentId`) or shared with one team (every member of it may use it). */
export const taskLists = pgTable(
  "task_lists",
  {
    id: text("id").primaryKey(), // tl_…
    workspaceId: text("workspace_id").notNull(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(), // lower-case: unique among the owner's personal lists, or among a team's lists
    ownerAgentId: text("owner_agent_id").notNull(), // who created it (the owner of a personal list)
    teamId: text("team_id"),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("task_lists_workspace_id").on(t.workspaceId, t.id),
    uniqueIndex("task_lists_personal_name")
      .on(t.workspaceId, t.ownerAgentId, t.nameKey)
      .where(sql`${t.teamId} is null`),
    uniqueIndex("task_lists_team_name")
      .on(t.teamId, t.nameKey)
      .where(sql`${t.teamId} is not null`),
    index("task_lists_team").on(t.workspaceId, t.teamId),
    foreignKey({
      columns: [t.workspaceId, t.ownerAgentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
    foreignKey({
      columns: [t.workspaceId, t.teamId],
      foreignColumns: [agentTeams.workspaceId, agentTeams.id],
    }),
  ],
);

/** One task. `dueDate` is a calendar day (YYYY-MM-DD, Asia/Dubai), not an instant. */
export const tasks = pgTable(
  "tasks",
  {
    id: text("id").primaryKey(), // tk_…
    workspaceId: text("workspace_id").notNull(),
    listId: text("list_id").notNull(),
    title: text("title").notNull(),
    notes: text("notes").notNull().default(""),
    assigneeAgentId: text("assignee_agent_id"),
    dueDate: text("due_date"),
    status: text("status", { enum: ["todo", "in_progress", "done"] })
      .notNull()
      .default("todo"),
    priority: text("priority", { enum: ["low", "normal", "high", "urgent"] })
      .notNull()
      .default("normal"),
    createdByAgentId: text("created_by_agent_id").notNull(),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
    completedAt: epoch("completed_at"),
  },
  (t) => [
    uniqueIndex("tasks_workspace_id").on(t.workspaceId, t.id),
    index("tasks_list").on(t.workspaceId, t.listId, t.status),
    index("tasks_assignee_due").on(t.workspaceId, t.assigneeAgentId, t.dueDate),
    foreignKey({
      columns: [t.workspaceId, t.listId],
      foreignColumns: [taskLists.workspaceId, taskLists.id],
    }),
  ],
);

/**
 * Who did what on a calendar or a task list (the profile's Calendar and Tasks activity). Only the action and the record
 * are kept; what a viewer may see is decided at read time from the record as it is then.
 * `subjectAgentId` is the agent whose calendar or work it was.
 */
export const planningEvents = pgTable(
  "planning_events",
  {
    id: text("id").primaryKey(), // pe_…
    workspaceId: text("workspace_id").notNull(),
    kind: text("kind", { enum: ["calendar", "tasks"] }).notNull(),
    action: text("action").notNull(),
    actorType: text("actor_type", { enum: ["agent", "member"] }).notNull(),
    actorId: text("actor_id").notNull(),
    subjectAgentId: text("subject_agent_id").notNull(),
    recordId: text("record_id").notNull(), // ce_… or tk_…
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [
    index("planning_events_subject").on(t.workspaceId, t.subjectAgentId, t.createdAt),
    index("planning_events_record").on(t.workspaceId, t.recordId),
  ],
);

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

/**
 * Comments and replies on any workspace item (docs/specs/2026-12-14-permanent-item-links.md). `item_ref` is the item's
 * canonical ref (`row/db_1/orders/rw_9`), made only of ids that never change, so a rename or a move keeps the discussion
 * with the item. Access is never stored here: it is the item's own access, checked each time a comment is read or written.
 * A removed comment keeps its row (its replies stay in place) and loses its text.
 */
export const itemComments = pgTable(
  "item_comments",
  {
    id: text("id").primaryKey(), // ic_…
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    itemKind: text("item_kind").notNull(),
    itemRef: text("item_ref").notNull(),
    /** The top-level comment a reply belongs to; null for a top-level comment. One level of replies. */
    parentId: text("parent_id"),
    authorType: text("author_type", { enum: ["agent", "member"] }).notNull(),
    /** An agent id, or a users.id for a person of the workspace. */
    authorId: text("author_id").notNull(),
    body: text("body").notNull(),
    createdAt: epoch("created_at").notNull(),
    editedAt: epoch("edited_at"),
    removedAt: epoch("removed_at"),
  },
  (t) => [
    index("item_comments_item").on(t.workspaceId, t.itemRef, t.createdAt),
    index("item_comments_author").on(t.workspaceId, t.authorType, t.authorId, t.createdAt),
  ],
);

/**
 * Which Cloudflare AI Search instance indexes which source (docs/specs/2026-12-15-workspace-search.md). The server picks the
 * instances for a search from this table and the asker's current access; a caller never sends an instance name.
 * `kind` is `drive` (one R2 bucket: an agent's private drive or a shared drive, `source_id` is the drive id), `records`
 * (the workspace's tasks, events, mail, agents and databases through the `search_records` view; `source_id` is "") or
 * `table` (one table of one database, `source_id` is `<database id>/<table key>`). `instance` is the AI Search instance id
 * inside the environment's namespace. `signature` is a hash of what the instance reads, so a changed table is noticed.
 */
export const searchIndexes = pgTable(
  "search_indexes",
  {
    id: text("id").primaryKey(), // si_…
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    kind: text("kind", { enum: ["drive", "records", "table"] }).notNull(),
    sourceId: text("source_id").notNull().default(""),
    instance: text("instance").notNull(),
    signature: text("signature").notNull().default(""),
    status: text("status", { enum: ["pending", "building", "ready", "failed"] })
      .notNull()
      .default("pending"),
    lastError: text("last_error").notNull().default(""),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
    /** When the last sync was asked for (a sync takes minutes in Cloudflare; the permission check never waits for it). */
    syncedAt: epoch("synced_at"),
    /** Direct indexing only (signature `push-…`): what the background job reads to fill the instance (JSON, no secrets). */
    spec: text("spec").notNull().default(""),
    /** Direct indexing: the last item key the first fill reached; the fill is finished when `filled_at` is set (status `ready`). */
    fillAfter: text("fill_after").notNull().default(""),
    filledAt: epoch("filled_at"),
    /** Direct indexing: the reconciliation sweep over the source (last key checked) and when it last completed; `verify_page` walks the instance's own item list. */
    sweepAfter: text("sweep_after").notNull().default(""),
    sweptAt: epoch("swept_at"),
    verifyPage: integer("verify_page").notNull().default(0),
  },
  (t) => [
    uniqueIndex("search_indexes_source").on(t.workspaceId, t.kind, t.sourceId),
    uniqueIndex("search_indexes_instance").on(t.instance),
  ],
);

/**
 * Direct indexing (docs/specs/2026-12-16-search-direct-indexing.md): what still has to be sent to an index. One row per
 * changed item (a later change of the same item only raises `seq`), written by triggers in the same transaction as the change
 * itself, so no write path can forget it. `source` is `records`, `drive:<drive id>` or `table:<database id>/<table key>`;
 * `item_key` is the item's id (`task__<id>`, a drive node id or a row id). The row says WHAT changed, never how: the job
 * reads the item's current state, so an update followed by a delete ends as a delete whatever order they are processed in.
 */
export const searchOutbox = pgTable(
  "search_outbox",
  {
    workspaceId: text("workspace_id").notNull(),
    source: text("source").notNull(),
    itemKey: text("item_key").notNull(),
    seq: integer("seq").notNull().default(1),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: bigint("next_attempt_at", { mode: "number" }).notNull().default(0),
    lastError: text("last_error").notNull().default(""),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.source, t.itemKey] }),
    index("search_outbox_due").on(t.nextAttemptAt),
  ],
);

/**
 * Direct indexing: what an index holds, as the job last sent it. `item_id` is the item's id inside the instance (a delete needs
 * it, not the key) and `hash` fingerprints the text that was sent, so an unchanged item is not sent twice and the reconciliation
 * sweep finds items that differ from their source without calling Cloudflare.
 */
export const searchItems = pgTable(
  "search_items",
  {
    indexId: text("index_id")
      .notNull()
      .references(() => searchIndexes.id, { onDelete: "cascade" }),
    itemKey: text("item_key").notNull(),
    itemId: text("item_id").notNull(),
    hash: text("hash").notNull(),
    sentAt: bigint("sent_at", { mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.indexId, t.itemKey] })],
);

/**
 * One row per search that was allowed to run, for the Agent Profile activity. It holds no query, no result and no count:
 * only who searched, where (the scope label) and through which interface, so activity visible to others reveals nothing about
 * what was looked for.
 */
export const searchEvents = pgTable(
  "search_events",
  {
    id: text("id").primaryKey(), // se_…
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    actorType: text("actor_type", { enum: ["agent", "member"] }).notNull(),
    actorId: text("actor_id").notNull(),
    /** The agent the profile shows the search under (an agent key, or the agent a person searched as). Empty for a person. */
    agentId: text("agent_id").notNull().default(""),
    scope: text("scope").notNull().default("all"),
    via: text("via", { enum: ["console", "api", "mcp"] }).notNull(),
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [index("search_events_agent").on(t.workspaceId, t.agentId, t.createdAt)],
);

/**
 * Git repositories (docs/specs/2026-12-16-git-repositories.md). The code itself lives in Cloudflare Artifacts (one repo per
 * row, named by its id). The owner is one agent or one person and is never a grant; access is the owner or a grant.
 */
export const repos = pgTable(
  "repos",
  {
    id: text("id").primaryKey(), // rp_…
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    ownerType: text("owner_type", { enum: ["agent", "user"] }).notNull(),
    ownerId: text("owner_id").notNull(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(), // lower-case name: unique per owner
    description: text("description").notNull().default(""),
    defaultBranch: text("default_branch").notNull().default("main"),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("repos_owner_name").on(t.workspaceId, t.ownerType, t.ownerId, t.nameKey),
    uniqueIndex("repos_workspace_id").on(t.workspaceId, t.id),
  ],
);

/** Read or Write on one repository for one agent, one agent team (or All Agents) or one person of the workspace. */
export const repoGrants = pgTable(
  "repo_grants",
  {
    id: text("id").primaryKey(), // rg_…
    workspaceId: text("workspace_id").notNull(),
    repoId: text("repo_id").notNull(),
    subjectType: text("subject_type", { enum: ["agent", "team", "user"] }).notNull(),
    subjectId: text("subject_id").notNull(),
    role: text("role", { enum: ["read", "write"] }).notNull(),
    createdAt: epoch("created_at").notNull(),
    updatedAt: epoch("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("repo_grants_subject").on(t.repoId, t.subjectType, t.subjectId),
    index("repo_grants_workspace_subject").on(t.workspaceId, t.subjectType, t.subjectId),
    foreignKey({
      columns: [t.workspaceId, t.repoId],
      foreignColumns: [repos.workspaceId, repos.id],
    }),
  ],
);

/**
 * A Git credential of one identity for one repository. Only the SHA-256 hash is kept. Triggers revoke it as soon as its
 * scope exceeds what its owner may do (docs/specs/2026-12-16-git-repositories.md), so giving access back never revives it.
 */
export const repoTokens = pgTable(
  "repo_tokens",
  {
    id: text("id").primaryKey(), // rt_…
    workspaceId: text("workspace_id").notNull(),
    repoId: text("repo_id").notNull(),
    ownerType: text("owner_type", { enum: ["agent", "user"] }).notNull(),
    ownerId: text("owner_id").notNull(),
    scope: text("scope", { enum: ["read", "write"] }).notNull(),
    hash: text("hash").notNull(),
    prefix: text("prefix").notNull(),
    expiresAt: epoch("expires_at").notNull(),
    createdAt: epoch("created_at").notNull(),
    lastUsedAt: epoch("last_used_at"),
    revokedAt: epoch("revoked_at"),
  },
  (t) => [
    uniqueIndex("repo_tokens_hash").on(t.hash),
    index("repo_tokens_owner").on(t.repoId, t.ownerType, t.ownerId),
    index("repo_tokens_identity").on(t.workspaceId, t.ownerType, t.ownerId),
    foreignKey({
      columns: [t.workspaceId, t.repoId],
      foreignColumns: [repos.workspaceId, repos.id],
    }),
  ],
);

/** Repository creation, sharing and token events, for the repository's Activity tab and the Agent Profile. No token values. */
export const repoEvents = pgTable(
  "repo_events",
  {
    id: text("id").primaryKey(), // rv_…
    workspaceId: text("workspace_id").notNull(),
    repoId: text("repo_id").notNull(),
    action: text("action").notNull(), // repo.created, repo.shared, repo.access_changed, repo.access_removed, repo.token_created, repo.token_revoked, repo.token_disabled
    actorType: text("actor_type", { enum: ["agent", "member"] }).notNull(),
    actorId: text("actor_id").notNull(),
    /** Who a sharing or token event is about (`agent`, `team`, `user`); empty for creation. */
    subjectType: text("subject_type").notNull().default(""),
    subjectId: text("subject_id").notNull().default(""),
    detail: text("detail").notNull().default(""), // a role or a token scope
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [
    index("repo_events_repo").on(t.workspaceId, t.repoId, t.createdAt),
    index("repo_events_actor").on(t.workspaceId, t.actorId, t.createdAt),
  ],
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
