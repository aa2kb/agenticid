/**
 * Who may do what in a drive. Roles, from least to most: Viewer, Editor, Owner. The owner comes from the drive itself;
 * a grant names one agent or one agent team, and an agent with several grants gets the highest. Every function that
 * opens a drive takes `Who` and refuses with 404 what that agent cannot see.
 */
import type { driveBuckets, drives } from "@schema";

/** The workspace and agent making the call. */
export type Who = { workspaceId: string; agentId: string };
export type Role = "owner" | "editor" | "viewer";
export type DriveRow = typeof drives.$inferSelect;
export type BucketRow = typeof driveBuckets.$inferSelect;

/** A drive the caller may see, with its bucket and the caller's role. */
export type OpenedDrive = { drive: DriveRow; bucket: BucketRow; role: Role };

const RANK: Readonly<Record<Role, number>> = { viewer: 1, editor: 2, owner: 3 };

/** Whether a role is the needed one or a higher one. */
export const atLeast = (role: Role, needed: Role): boolean => RANK[role] >= RANK[needed];

/** What each role may do. */
export const can = {
  read: (role: Role): boolean => atLeast(role, "viewer"),
  write: (role: Role): boolean => atLeast(role, "editor"),
  manage: (role: Role): boolean => role === "owner",
};
