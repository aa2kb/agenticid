import type { Statement } from "./store";

/** The first statement of every schema change: fails the whole batch when someone else changed the schema meanwhile. */
export const versionGuard = (version: number): Statement => ({
  sql: `UPDATE "_ag_meta" SET "version" = CASE WHEN "version" = ? THEN "version" + 1 ELSE NULL END WHERE "id" = 1`,
  params: [version],
});
