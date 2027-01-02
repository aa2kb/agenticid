/** Search indexes, what still has to be sent to them, what they hold, and who searched. */
import {
  bigint,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { epoch } from "./epoch.ts";
import { workspaces } from "./workspaces.ts";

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
