const SAFE = /^[A-Za-z0-9_]+$/;

/** What the index of a workspace's records reads. */
export function recordsQuery(workspaceId: string): string {
  if (!SAFE.test(workspaceId)) throw new Error("Unsafe workspace id");
  return `SELECT id, title, content, kind AS meta_kind, updated_at AS meta_updated FROM (SELECT * FROM search_records UNION ALL SELECT * FROM search_database_records) WHERE workspace_id = '${workspaceId}'`;
}
