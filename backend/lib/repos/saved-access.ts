import { ApiProblemError } from "../api/problem";
import type { Access } from "./access-entry";
import { grantRows } from "./grant-rows";
import type { GrantRow, RepoRow } from "./model";
import { namedAccess } from "./named-access";

/** The grant after a change, read again. It is gone when someone else removed it at the same moment. */
export async function savedAccess(
  repo: RepoRow,
  isWanted: (grant: GrantRow) => boolean,
): Promise<Access> {
  const rows = await grantRows(repo);
  const grant = rows.find((row) => isWanted(row));
  if (!grant) {
    throw new ApiProblemError(409, "conflict", "Access changed while you were saving. Try again");
  }
  return namedAccess(grant);
}
