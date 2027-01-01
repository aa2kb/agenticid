import type { IndexRow } from "./index-row";
import { provisionIndex } from "./provision-index";
import { recordsQuery } from "./records-query";

/** The one index of a workspace's tasks, events, mail, agents and databases, created on the first search. */
export async function ensureRecordsIndex(workspaceId: string): Promise<IndexRow> {
  return provisionIndex({
    workspaceId,
    kind: "records",
    sourceId: "",
    signature: "records-v1",
    specFor: (instance) => ({
      kind: "records",
      instance,
      workspaceId,
      query: recordsQuery(workspaceId),
    }),
  });
}
