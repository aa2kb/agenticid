import { driveNodes } from "@schema";
import { and, desc, eq, ilike, inArray } from "void/db";

import { itemRef } from "@/lib/items/item-ref";
import { db } from "@/server/database";

import type { Candidate } from "./candidate";
import type { IndexRow } from "./index-row";
import { literalLookup } from "./literal-lookup";
import { MAX_RESULTS_PER_REQUEST } from "./types";

const MAX_WORDS = 8;
const MAX_DRIVES = 90;

type NamedFile = typeof driveNodes.$inferSelect;

const nameWords = (query: string): string[] =>
  query
    .split(/\s+/)
    .map((word) => word.replaceAll(/[%_]/g, ""))
    .filter((word) => word.length > 1)
    .slice(0, MAX_WORDS);

async function namedFiles(
  workspaceId: string,
  driveIds: string[],
  words: string[],
): Promise<NamedFile[]> {
  return db
    .select()
    .from(driveNodes)
    .where(
      and(
        eq(driveNodes.workspaceId, workspaceId),
        inArray(driveNodes.driveId, driveIds.slice(0, MAX_DRIVES)),
        eq(driveNodes.kind, "file"),
        ...words.map((word) => ilike(driveNodes.name, `%${word}%`)),
      ),
    )
    .orderBy(desc(driveNodes.updatedAt))
    .limit(MAX_RESULTS_PER_REQUEST);
}

/** A name that holds every word ranks first. */
const nameCandidate = ({ id, name, updatedAt }: NamedFile, index: IndexRow): Candidate => ({
  ref: itemRef("file", id),
  text: name,
  score: 1,
  at: updatedAt.getTime(),
  index,
  key: id,
});

/**
 * A bucket source indexes what is IN a file, not the name it has in the drive. So for the drive indexes Cloudflare answers, the
 * app matches the names itself: every word of the query must be in the name. Only drives already found openable are read.
 */
export async function nameMatches(
  workspaceId: string,
  rows: IndexRow[],
  query: string,
): Promise<Candidate[]> {
  const words = nameWords(query);
  if (rows.length === 0 || words.length === 0) return [];
  const byDrive = new Map(rows.map((row) => [row.sourceId, row]));
  const files = await namedFiles(workspaceId, [...byDrive.keys()], words);
  const literal = literalLookup(query) ?? "";
  return files.flatMap((file) => {
    const index = byDrive.get(file.driveId);
    return index && file.name.toLowerCase().includes(literal) ? [nameCandidate(file, index)] : [];
  });
}
