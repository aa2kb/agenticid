import { driveNodes, searchPdfs } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import { inChunks } from "./in-chunks";
import { sectionKey } from "./section-key";
import type { PdfRange } from "./section-key";
import { sectionNode } from "./section-node";
import type { RawHit } from "./types";

/** One query names at most this many files. */
const BATCH = 80;

/** A page range that was published, and the drive that holds its PDF. */
export type VerifiedSection = { driveId: string; range: PdfRange };

type Manifest = { pdf: typeof searchPdfs.$inferSelect; objectKey: string | null };

async function readyPdfs(workspaceId: string, ids: string[]): Promise<Manifest[]> {
  return db
    .select({ pdf: searchPdfs, objectKey: driveNodes.objectKey })
    .from(searchPdfs)
    .innerJoin(
      driveNodes,
      and(
        eq(driveNodes.id, searchPdfs.nodeId),
        eq(driveNodes.driveId, searchPdfs.driveId),
        eq(driveNodes.workspaceId, searchPdfs.workspaceId),
      ),
    )
    .where(
      and(
        eq(searchPdfs.workspaceId, workspaceId),
        eq(searchPdfs.status, "ready"),
        eq(driveNodes.contentType, "application/pdf"),
        eq(driveNodes.kind, "file"),
        inArray(searchPdfs.nodeId, ids),
      ),
    );
}

/** Every published page range of these files, by the key its text is kept under. */
async function publishedSections(
  workspaceId: string,
  ids: string[],
): Promise<[string, VerifiedSection][]> {
  const manifests = await readyPdfs(workspaceId, ids);
  return manifests
    .filter(({ pdf, objectKey }) => objectKey === `nodes/${pdf.nodeId}`)
    .flatMap(({ pdf }) =>
      pdf.ranges.map((range): [string, VerifiedSection] => [
        sectionKey(pdf.nodeId, range),
        { driveId: pdf.driveId, range },
      ]),
    );
}

/** Never trust a parsed key by itself. Match only a published range of the original immutable node in this workspace and drive. */
export async function verifiedSections(
  workspaceId: string,
  hits: RawHit[],
): Promise<Map<string, VerifiedSection>> {
  const ids = [...new Set(hits.flatMap((hit) => sectionNode(hit.key) ?? []))];
  const requested = new Set(hits.map((hit) => hit.key));
  const verified = new Map<string, VerifiedSection>();
  for (const part of inChunks(ids, BATCH)) {
    const published = await publishedSections(workspaceId, part);
    for (const [key, section] of published) {
      if (requested.has(key)) verified.set(key, section);
    }
  }
  return verified;
}
