import type { GrantRole, GrantRow, NamedSubject } from "./model";
import { refKey } from "./ref-key";

export type Access = {
  id: string;
  subject: NamedSubject;
  role: GrantRole;
  createdAt: number;
  updatedAt: number;
};

/** A grant as the API shows it. `names` comes from `namesOf`. */
export function accessEntry(grant: GrantRow, names: ReadonlyMap<string, string>): Access {
  const subject = { type: grant.subjectType, id: grant.subjectId };
  return {
    id: grant.id,
    subject: { ...subject, name: names.get(refKey(subject)) ?? "" },
    role: grant.role,
    createdAt: grant.createdAt.getTime(),
    updatedAt: grant.updatedAt.getTime(),
  };
}
