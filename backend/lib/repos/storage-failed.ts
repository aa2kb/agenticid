import { ApiProblem } from "../api/problem";
import { logFailure } from "../log-failure";

const log = logFailure("Git storage failed", "error");

/** Storage failures are the provider's, not the caller's: they are logged and answered 503. */
export function storageFailed(error: unknown): ApiProblem {
  if (error instanceof ApiProblem) return error;
  log(error);
  return new ApiProblem(
    503,
    "repo_storage_unavailable",
    "Git storage did not answer. Try again in a moment",
  );
}
