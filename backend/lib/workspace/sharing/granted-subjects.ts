import { databaseGrants, driveGrants, repoGrants, users } from "@schema";
import { and, asc, eq, inArray, sql } from "void/db";

import { db } from "@/server/database";

import type { Principal } from "../sharing";
import { idsOf } from "./ids-of";

/** What can be shared. */
export type SharedKind = "database" | "drive" | "repo";
/** One subject something was shared with, and its role there. */
export type GrantedSubject = Pick<Principal, "id" | "type"> & { parent: string; role: string };

const SOURCES = {
  database: { grants: databaseGrants, parent: databaseGrants.databaseId },
  drive: { grants: driveGrants, parent: driveGrants.driveId },
  repo: { grants: repoGrants, parent: repoGrants.repoId },
};

/** Which of these people deleted their account. */
async function deletedUsers(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(sql`${users.deletedAt} is not null`, inArray(users.id, idsOf(ids))));
  return new Set(rows.map((row) => row.id));
}

/** Who each of these items is shared with, oldest first, without people who deleted their account. */
export async function grantedSubjects(
  kind: SharedKind,
  workspaceId: string,
  ids: string[],
): Promise<Map<string, GrantedSubject[]>> {
  const { grants, parent } = SOURCES[kind];
  const subjects: GrantedSubject[] = await db
    .select({ parent, type: grants.subjectType, id: grants.subjectId, role: grants.role })
    .from(grants)
    .where(and(eq(grants.workspaceId, workspaceId), inArray(parent, idsOf(ids))))
    .orderBy(asc(grants.createdAt), asc(grants.id));
  const people = subjects.filter(({ type }) => type === "user");
  const deleted = await deletedUsers(people.map(({ id }) => id));
  const groups = new Map<string, GrantedSubject[]>();
  for (const subject of subjects) {
    const isGone = subject.type === "user" && deleted.has(subject.id);
    if (isGone && subject.role !== "owner") continue;
    groups.set(subject.parent, [...(groups.get(subject.parent) ?? []), subject]);
  }
  return groups;
}
