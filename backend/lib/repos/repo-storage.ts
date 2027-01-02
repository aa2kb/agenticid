import { ApiProblemError } from "../api/problem";
import { configuredRepoStorage } from "./current-storage";
import type { RepoStorage } from "./storage-types";

/** The Git storage of this deployment; without one, every repository call answers 503. */
export async function repoStorage(): Promise<RepoStorage> {
  const found = await configuredRepoStorage();
  if (found) return found;
  throw new ApiProblemError(
    503,
    "repos_unavailable",
    "Git repositories are not set up on this deployment",
  );
}
