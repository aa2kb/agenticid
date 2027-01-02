import type { Sharing } from "./sharing";
import { grantedSubjects } from "./sharing/granted-subjects";
import type { SharedKind } from "./sharing/granted-subjects";
import { principalsFor } from "./sharing/principals-for";
import { rosterOf } from "./sharing/roster-of";
import type { SharedRow } from "./sharing/roster-of";

/** Only called after the ordinary access-filtered list. Never expose a private grant roster to a reader. */
export async function withSharing<Row extends SharedRow>(
  kind: SharedKind,
  workspaceId: string,
  rows: Row[],
): Promise<(Row & { sharing: Sharing })[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const subjects = await grantedSubjects(kind, workspaceId, ids);
  const lists = rows.map((row) => ({ row, ...rosterOf(row, subjects.get(row.id) ?? []) }));
  const named = lists.flatMap(({ owner, members }) => [owner, ...members]);
  const principalFor = await principalsFor(workspaceId, named);
  return lists.map(({ row, owner, shared, members, overflow }) => ({
    ...row,
    sharing: {
      shared,
      owner: principalFor(owner),
      members: members.map((member) => principalFor(member)),
      overflow,
    },
  }));
}
