import { driveBuckets, driveNodes } from "@schema";
import { and, asc, desc, eq } from "void/db";

import { db } from "@/server/database";

import { bucketStore } from "../drive/current-store";
import type { FileTextReader } from "./file-text";
import type { LocalDoc } from "./local-doc";
import type { IndexSpec } from "./types";
import { warnAtCap } from "./warn-at-cap";

type DriveSpec = Extract<IndexSpec, { kind: "drive" }>;
/** What one collector keeps between its reads. */
type Collecting = {
  /** The cap per index. */
  readonly maxDocs: number;
  readonly textReader: FileTextReader;
};

async function driveOf(spec: DriveSpec): Promise<string | undefined> {
  const [bucket] = await db
    .select({ driveId: driveBuckets.driveId })
    .from(driveBuckets)
    .where(
      and(
        eq(driveBuckets.workspaceId, spec.workspaceId),
        eq(driveBuckets.physicalName, spec.bucket),
      ),
    )
    .limit(1);
  return bucket?.driveId;
}

/** The newest files of a drive, each with its name and, when it has any to read, its text. */
export async function driveDocs(
  spec: DriveSpec,
  { maxDocs, textReader }: Collecting,
): Promise<LocalDoc[]> {
  const store = bucketStore();
  if (!store) return [];
  const driveId = await driveOf(spec);
  if (driveId === undefined) return [];
  const files = await db
    .select()
    .from(driveNodes)
    .where(
      and(
        eq(driveNodes.workspaceId, spec.workspaceId),
        eq(driveNodes.driveId, driveId),
        eq(driveNodes.kind, "file"),
      ),
    )
    .orderBy(desc(driveNodes.updatedAt), asc(driveNodes.id))
    .limit(maxDocs);
  warnAtCap("drive", files.length, maxDocs);
  const docs: LocalDoc[] = [];
  const textOf = textReader(store, spec.bucket);
  for (const file of files) {
    // The file's name is always indexed; its text only when there is any to read (newest files first).
    const body = await textOf(file);
    docs.push({
      key: file.objectKey,
      text: `${file.name}\n${body}`,
      at: file.updatedAt.getTime(),
      metadata: { kind: "file" },
    });
  }
  return docs;
}
