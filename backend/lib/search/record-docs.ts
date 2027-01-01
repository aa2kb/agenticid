import { sql } from "void/db";

import { db } from "@/server/database";

import { groupBy } from "./group-by";
import type { LocalDoc } from "./local-doc";
import { rowValues } from "./row-values";
import { textOrEmpty } from "./text-or-empty";
import type { IndexSpec } from "./types";
import { warnAtCap } from "./warn-at-cap";

const COLUMNS = ["id", "kind", "title", "content", "updated_at"] as const;

/** The size of the largest kind among the records. */
const largestKind = (kinds: string[]): number =>
  Math.max(0, ...groupBy(kinds, (kind) => kind).map((same) => same.length));

/** The newest records of each kind in the workspace. */
export async function recordDocs(
  spec: Extract<IndexSpec, { kind: "records" }>,
  maxDocs: number,
): Promise<LocalDoc[]> {
  const { rows } = await db.execute(
    sql`SELECT id, kind, title, content, updated_at FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY kind ORDER BY updated_at DESC, id) AS n FROM (SELECT * FROM search_records UNION ALL SELECT * FROM search_database_records) AS records WHERE workspace_id = ${spec.workspaceId}) AS ranked WHERE n <= ${maxDocs}`,
  );
  const records = rows.map((row) => {
    const [id, kind, title, content, updated] = rowValues(row, COLUMNS);
    return {
      key: `${String(id)}.md`,
      kind: String(kind),
      text: `${textOrEmpty(title)}\n${textOrEmpty(content)}`,
      at: Number(updated) || null,
    };
  });
  warnAtCap("workspace records", largestKind(records.map(({ kind }) => kind)), maxDocs);
  return records.map(({ kind, ...doc }) => ({ ...doc, metadata: { kind } }));
}
