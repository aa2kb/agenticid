/** Git repositories, who may use them, their tokens and activity. */
import { foreignKey, index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";

import { epoch } from "./epoch.ts";
import { workspaces } from "./workspaces.ts";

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
