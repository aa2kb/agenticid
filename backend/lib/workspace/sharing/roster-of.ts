import type { Principal } from "../sharing";
import type { GrantedSubject } from "./granted-subjects";

/** How many members a list shows before it only counts them. */
const SHOWN_MEMBERS = 4;

/** Someone who still needs a name and an avatar. */
export type Identity = Pick<Principal, "id" | "type"> & { name?: string };
type Named = { type?: "agent" | "user"; id: string; name: string };
/** An item of an access-filtered list, with the caller's own role on it. */
export type SharedRow = { id: string; role: string; kind?: string } & (
  | { owner: Named }
  | { creator: Named }
);
/** Who owns an item and who else is on it, before their names are looked up. */
export type Roster = {
  owner: Identity;
  shared: boolean;
  members: Identity[];
  overflow: number;
};

/** The roster of one item. Only its owner sees the members; a reader learns no more than that it is shared. */
export function rosterOf(row: SharedRow, subjects: GrantedSubject[]): Roster {
  const named = "owner" in row ? row.owner : row.creator;
  const owner: Identity = subjects.find(({ role }) => role === "owner") ?? {
    type: "agent",
    ...named,
  };
  const others = subjects.filter((subject) => subject !== owner);
  const isOwner = row.role === "owner";
  const members = isOwner ? others : [];
  return {
    owner,
    shared: row.kind === "shared" || others.length > 0 || !isOwner,
    members: members.slice(0, SHOWN_MEMBERS),
    overflow: Math.max(0, members.length - SHOWN_MEMBERS),
  };
}
