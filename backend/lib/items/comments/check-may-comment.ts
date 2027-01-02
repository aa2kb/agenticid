import { ApiProblemError } from "../../api/problem";
import type { ResolvedItem } from "../item";

/** Refuses who may read the item but not take part in its discussion. */
export function checkMayComment({ access }: ResolvedItem): void {
  if (access.comment) return;
  throw new ApiProblemError(403, "forbidden", "You can read this item but not comment on it");
}
