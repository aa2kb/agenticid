import { ApiProblemError } from "../api/problem";
import { logFailure } from "../log-failure";

const log = logFailure("Git storage failed", "error");

/** Storage failures are the provider's, not the caller's: they are logged and answered 503. */
export function storageFailed(error: unknown): ApiProblemError {
  if (error instanceof ApiProblemError) return error;
  log(error);
  return new ApiProblemError(
    503,
    "repo_storage_unavailable",
    "Git storage did not answer. Try again in a moment",
  );
}
