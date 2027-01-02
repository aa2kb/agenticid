import { ApiProblemError } from "../api/problem";

/** Stops a write during a cutover. */
export function refuseWrite(): never {
  throw new ApiProblemError(
    503,
    "temporarily_read_only",
    "Maintenance in progress. Retry this write shortly.",
  );
}
