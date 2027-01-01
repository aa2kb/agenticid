/**
 * Who may do what in a database. Roles, from least to most: Viewer, Commenter, Editor, Owner. A grant names one agent
 * or one agent team (All Agents is every active agent), one person of the workspace, or the whole workspace (every
 * agent and every member); a caller with several grants gets the highest. There is no
 * implicit access: a personal database starts with its creator as the only owner, and admins have no automatic role.
 * Every function that opens a database refuses with the safe 404 what the caller cannot see.
 */
import type { databaseInstances, databases } from "@schema";

export type Who = {
  workspaceId: string;
  agentId: string;
  /** The signed-in person (users.id) when the call comes from the console; agent keys have none. */
  userId?: string;
};
export const ROLES = ["viewer", "commenter", "editor", "owner"] as const;
export type Role = (typeof ROLES)[number];
export type DatabaseRow = typeof databases.$inferSelect;
export type InstanceRow = typeof databaseInstances.$inferSelect;

/** A database the caller may see, with its D1 mapping and the caller's role. */
export type Opened = { database: DatabaseRow; instance: InstanceRow; role: Role };

const RANK: Readonly<Record<Role, number>> = { viewer: 1, commenter: 2, editor: 3, owner: 4 };

/** Whether a role is the needed one or a higher one. */
export const atLeast = (role: Role, needed: Role): boolean => RANK[role] >= RANK[needed];

/** What each role may do. */
export const can = {
  read: (role: Role): boolean => atLeast(role, "viewer"),
  comment: (role: Role): boolean => atLeast(role, "commenter"),
  write: (role: Role): boolean => atLeast(role, "editor"),
  manage: (role: Role): boolean => role === "owner",
};
