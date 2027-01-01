import { accessEntry } from "./access-entry";
import type { Access } from "./access-entry";
import { grantRows } from "./grant-rows";
import type { GrantRow, NamedSubject, Who } from "./model";
import { namesOf } from "./names-of";
import { ownerOf } from "./owner-of";
import { ownerOnly } from "./owner-only";
import { refKey } from "./ref-key";

export type AccessList = {
  owner: NamedSubject & { type: Who["type"] };
  access: Access[];
};

const subjectOf = (grant: GrantRow): Pick<NamedSubject, "type" | "id"> => ({
  type: grant.subjectType,
  id: grant.subjectId,
});

/** The owner of a repository and everyone it is shared with. A person whose account is deleted is left out. */
export async function listAccess(who: Who, repoId: string): Promise<AccessList> {
  const { repo } = await ownerOnly(who, repoId);
  const owner = ownerOf(repo);
  const grants = await grantRows(repo);
  const names = await namesOf(who.workspaceId, [owner, ...grants.map((grant) => subjectOf(grant))]);
  return {
    owner: { ...owner, name: names.get(refKey(owner)) ?? "" },
    access: grants
      .filter((grant) => grant.subjectType !== "user" || names.has(refKey(subjectOf(grant))))
      .map((grant) => accessEntry(grant, names)),
  };
}
