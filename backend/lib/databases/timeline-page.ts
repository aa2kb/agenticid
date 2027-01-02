import { z } from "zod";

import { LIMITS } from "@/lib/databases/limits";

import { timeCursor } from "../api/time-cursor";
import type { Ready } from "./ready";
import { runStatements } from "./run-statements";
import type { Cell, Row, Statement } from "./store";
import { timelineEntry } from "./timeline-entry";
import type { TimelineEntry } from "./timeline-entry";

export type TimelineQuery = {
  filter?: "all" | "comments" | "activity" | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
};
export type TimelineCounts = { all: number; comments: number; activity: number };
export type TimelinePage = {
  entries: TimelineEntry[];
  counts: TimelineCounts;
  next: string | null;
};

const KINDS = { comments: "comment", activity: "activity" } as const;
const countsRow = z.object({ comments: z.number(), activity: z.number() });

/** One entry more than the page holds tells whether there is a next page. */
function entriesSelect(refId: string, query: TimelineQuery, limit: number): Statement {
  const { cursor, filter = "all" } = query;
  const where = [`"record_ref_id" = ?`, `NOT ("kind" = 'comment' AND "removed_at" IS NOT NULL)`];
  const params: Cell[] = [refId];
  if (filter !== "all") {
    where.push(`"kind" = ?`);
    params.push(KINDS[filter]);
  }
  if (cursor) {
    const [at, id] = timeCursor.decode(cursor);
    where.push(`("created_at" > ? OR ("created_at" = ? AND "id" > ?))`);
    params.push(at, at, id);
  }
  return {
    sql: `SELECT * FROM "record_timeline" WHERE ${where.join(" AND ")} ORDER BY "created_at" ASC, "id" ASC LIMIT ${limit + 1}`,
    params,
  };
}

const countsSelect = (refId: string): Statement => ({
  sql: `SELECT COALESCE(SUM("kind" = 'comment' AND "removed_at" IS NULL), 0) AS comments, COALESCE(SUM("kind" = 'activity'), 0) AS activity FROM "record_timeline" WHERE "record_ref_id" = ?`,
  params: [refId],
});

function presentCounts(row: Row | undefined): TimelineCounts {
  const { activity, comments } = countsRow.parse(row);
  return { all: comments + activity, comments, activity };
}

/** A page of the timeline under a record reference, oldest first, with the counts of the whole timeline. */
export async function timelinePage(
  source: Ready,
  refId: string,
  query: TimelineQuery,
): Promise<TimelinePage> {
  const limit = Math.min(Math.max(query.limit ?? LIMITS.pageDefault, 1), LIMITS.pageMax);
  const statements = [entriesSelect(refId, query, limit), countsSelect(refId)];
  const [found = [], counts] = await runStatements(source, statements);
  const entries = found.slice(0, limit).map((row) => timelineEntry(row));
  const last = found.length > limit ? entries.at(-1) : undefined;
  return {
    entries,
    counts: presentCounts(counts?.[0]),
    next: last ? timeCursor.encode(last.createdAt, last.id) : null,
  };
}
