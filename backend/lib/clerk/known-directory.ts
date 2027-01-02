import {
  clerkMemberships as members,
  clerkOrganizations as orgs,
  users,
  workspaces,
} from "@schema";
import { and, eq, isNotNull, isNull } from "void/db";

import { db } from "../database";
import type { Member } from "../directory/put-member";

/** The open records we have, which a snapshot of Clerk is compared with. */
export type KnownDirectory = {
  userIds: string[];
  /** From active workspaces and from stored organizations, each once. */
  orgIds: string[];
  roster: Member[];
};

const present = (rows: readonly { id: string | null }[]): string[] =>
  rows.flatMap(({ id }) => (id ? [id] : []));

/** Reads every person, organization and membership that is open in our database. */
export async function knownDirectory(): Promise<KnownDirectory> {
  const [known, linked, stored, roster] = await Promise.all([
    db
      .select({ id: users.clerkUserId })
      .from(users)
      .where(and(isNotNull(users.clerkUserId), isNull(users.deletedAt))),
    db
      .select({ id: workspaces.clerkOrgId })
      .from(workspaces)
      .where(and(isNotNull(workspaces.clerkOrgId), eq(workspaces.status, "active"))),
    db.select({ id: orgs.id }).from(orgs).where(isNull(orgs.deletedAt)),
    db.select().from(members).where(isNull(members.deletedAt)),
  ]);
  return {
    userIds: present(known),
    orgIds: [...new Set(present([...linked, ...stored]))],
    roster,
  };
}
