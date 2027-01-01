import { inChunks } from "./in-chunks";
import type { IndexRow } from "./index-row";
import { isServed } from "./is-served";
import { localInstance } from "./local-instance";
import type { Scope } from "./scope";
import { MAX_INSTANCES_PER_REQUEST } from "./types";
import type { SearchBackend } from "./types";

/** One native request: the instances it names, and who answers it. */
export type SearchBatch = {
  instances: string[];
  on: SearchBackend;
  kind?: string | undefined;
};

const batched = (group: readonly IndexRow[], on: SearchBackend, kind?: string): SearchBatch[] =>
  inChunks(
    group.map((row) => row.instance),
    MAX_INSTANCES_PER_REQUEST,
  ).map((instances) => ({ instances, on, kind }));

/** The requests one search makes, each within Cloudflare's limit of instances. */
export function searchBatches(
  rows: readonly IndexRow[],
  scope: Scope,
  backend: SearchBackend,
): SearchBatch[] {
  // A native record-kind filter only fits an instance that holds records, so those go in batches of their own.
  const nativeKind = scope.recordKinds?.length === 1 ? scope.recordKinds[0] : undefined;
  const split = (group: readonly IndexRow[], on: SearchBackend): SearchBatch[] => [
    ...batched(
      group.filter((row) => row.kind === "records"),
      on,
      nativeKind,
    ),
    ...batched(
      group.filter((row) => row.kind !== "records"),
      on,
    ),
  ];
  return [
    ...split(
      rows.filter((row) => isServed(row, backend)),
      backend,
    ),
    ...split(
      rows.filter((row) => !isServed(row, backend)),
      localInstance(),
    ),
  ];
}
