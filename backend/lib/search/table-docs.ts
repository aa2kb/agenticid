import { databaseStore } from "../databases/current-store";
import type { LocalDoc } from "./local-doc";
import type { IndexSpec } from "./types";
import { warnAtCap } from "./warn-at-cap";

/** The newest rows of a customer's table. */
export async function tableDocs(
  spec: Extract<IndexSpec, { kind: "table" }>,
  maxDocs: number,
): Promise<LocalDoc[]> {
  const store = databaseStore();
  if (!store) return [];
  const [rows = []] = await store.batch(spec.d1, [
    { sql: `SELECT * FROM (${spec.query}) ORDER BY meta_updated DESC, id LIMIT ${maxDocs}` },
  ]);
  warnAtCap("table", rows.length, maxDocs);
  return rows.map(({ id, title, content, meta_updated: updated }) => ({
    key: `${String(id)}.md`,
    text: `${String(title ?? "")}\n${String(content ?? "")}`,
    at: updated === undefined || updated === null ? null : Number(updated),
    metadata: { kind: "row" },
  }));
}
