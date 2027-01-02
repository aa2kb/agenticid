import { notFound } from "../api/not-found";
import { ApiProblemError } from "../api/problem";
import { logFailure } from "../log-failure";
import { can } from "./access";
import type { Who } from "./access";
import type { StoredObject } from "./bucket-store";
import { configuredStore } from "./configured-store";
import { OPAQUE } from "./content-type-for";
import { findNode } from "./find-node";
import type { NodeRow } from "./node-info";
import { openDrive } from "./open-drive";
import { parseRange } from "./parse-range";
import { StorageError } from "./storage-error";

/** The bytes of a file (or the requested range of them) with what an answer says about them. */
export type Delivery = {
  node: Pick<NodeRow, "name">;
  object: StoredObject;
  contentType: string;
  inline: boolean;
};

type FileRequest = {
  driveId: string;
  nodeId: string;
  /** The `Range` header. */
  range?: string | undefined;
  download: boolean;
};

const INLINE: ReadonlySet<string> = new Set([
  "image/png",
  "image/jpeg",
  "text/plain",
  "text/csv",
  "text/markdown",
]);

/** Types shown in the browser without a download. Everything else is an attachment. */
const isInline = (type: string): boolean => INLINE.has(type) || type.startsWith("audio/");

async function fetchBytes(read: () => Promise<StoredObject | null>): Promise<StoredObject | null> {
  try {
    return await read();
  } catch (error) {
    const isRefusal = error instanceof StorageError;
    logFailure(isRefusal ? "Drive read failed" : "Drive read stopped", "error")(error);
    throw new ApiProblemError(503, "drive_not_ready", "The file could not be read. Try again");
  }
}

/** The file's bytes (or the requested range of them) for an agent that may read the drive. */
export async function readFile(
  who: Who,
  { download, driveId, nodeId, range: header }: FileRequest,
): Promise<Delivery | { unsatisfiable: number }> {
  const { bucket, role } = await openDrive(who, driveId);
  if (!can.read(role)) throw notFound();
  const { workspaceId } = who;
  const node = await findNode({ workspaceId, driveId, id: nodeId, kind: "file" });
  if (bucket.status !== "ready") {
    throw new ApiProblemError(
      503,
      "drive_not_ready",
      "The drive's storage is not ready yet. Try again",
    );
  }
  const store = configuredStore();
  const range = parseRange(header, node.sizeBytes);
  if (range === "invalid") return { unsatisfiable: node.sizeBytes };
  const object = await fetchBytes(async () =>
    store.get(bucket.physicalName, node.objectKey, range),
  );
  if (!object) throw notFound();
  const contentType = node.contentType || OPAQUE;
  return { node, object, contentType, inline: !download && isInline(contentType) };
}
