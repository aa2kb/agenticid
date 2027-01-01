import { newId } from "../ids";
import type { IndexRow, IndexSource } from "./index-row";
import { instanceId } from "./instance-id";

/** Stands in for the registry row of a source that has none while nothing may be written. */
export function heldIndex({ workspaceId, kind, sourceId }: IndexSource): IndexRow {
  const now = new Date();
  return {
    id: newId("si"),
    workspaceId,
    kind,
    sourceId,
    instance: instanceId(),
    signature: "",
    spec: "",
    status: "pending",
    lastError: "",
    createdAt: now,
    updatedAt: now,
    syncedAt: null,
    fillAfter: "",
    filledAt: null,
    sweepAfter: "",
    sweptAt: null,
    verifyPage: 0,
  };
}
