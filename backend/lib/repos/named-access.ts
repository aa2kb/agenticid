import { accessEntry } from "./access-entry";
import type { Access } from "./access-entry";
import type { GrantRow } from "./model";
import { namesOf } from "./names-of";

/** One grant as the API shows it, with its subject's name looked up. */
export async function namedAccess(grant: GrantRow): Promise<Access> {
  const names = await namesOf(grant.workspaceId, [
    { type: grant.subjectType, id: grant.subjectId },
  ]);
  return accessEntry(grant, names);
}
