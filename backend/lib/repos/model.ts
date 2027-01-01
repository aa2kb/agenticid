/**
 * Who may do what with a repository. The owner (the agent or person who created it) may do everything; a grant gives
 * Read or Write to one agent, one agent team (All Agents is every active agent) or one person of the workspace, and the
 * highest applying grant wins. There is no implicit access: admins have no automatic role. What a caller cannot see is
 * the same safe 404 as what does not exist.
 */
import type { repoGrants, repos, repoTokens } from "@schema";

/** The identity acting: an agent (its key or Git token) or a signed-in person (the console or their Git token). */
export type Who = { workspaceId: string; type: "agent" | "user"; id: string };
export type Subject = { type: "agent" | "team" | "user"; id: string };
export type NamedSubject = Subject & { name: string };
export type RepoRow = typeof repos.$inferSelect;
export type GrantRow = typeof repoGrants.$inferSelect;
export type TokenRow = typeof repoTokens.$inferSelect;
export type GrantRole = GrantRow["role"];
export type Role = "owner" | GrantRole;
/** A repository the caller may open, and what the caller may do with it. */
export type Opened = { repo: RepoRow; role: Role };
/**
 * Whether the owner of a Git token is still there. `account`: the person's whole account is turned off, which applies to every
 * personal token, across repositories.
 */
export type OwnerStanding = "active" | "inactive" | "account";
