import { users, workspaces } from "@schema";
import { and, eq, inArray, isNull } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "./api/problem";
import { memberClerkIds } from "./clerk-orgs";
import { personName } from "./repos/person-name";

type MemberPerson = { id: string; name: string; email: string };

/** The members of the workspace's organization who have signed in to AgenticID. */
export async function memberPeople(workspaceId: string): Promise<MemberPerson[]> {
  const [workspace] = await db
    .select({ orgId: workspaces.clerkOrgId })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (!workspace?.orgId) return [];
  let clerkIds: string[];
  try {
    clerkIds = await memberClerkIds(workspace.orgId);
  } catch {
    throw new ApiProblemError(
      503,
      "members_unavailable",
      "The workspace members cannot be read right now. Try again in a moment",
    );
  }
  if (clerkIds.length === 0) return [];
  const rows = await db
    .select({ id: users.id, email: users.email, first: users.firstName, last: users.lastName })
    .from(users)
    .where(and(isNull(users.deletedAt), inArray(users.clerkUserId, clerkIds)));
  return rows
    .map((u) => ({ id: u.id, name: personName(u), email: u.email }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
}
