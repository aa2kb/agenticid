import { ApiProblemError } from "../api/problem";
import type { ApiRow } from "./present-row";

/**
 * Never an overwrite by default: the caller says which version of the row it saw (the same rule for the console, API
 * and CLI). Missing: 428; another edit in between: 409. Definition edits use `updatedAt` the same way (check-seen.ts).
 */
export function checkVersion({ version }: ApiRow, seen: number | undefined): number {
  if (seen === undefined) {
    throw new ApiProblemError(
      428,
      "version_required",
      `Send the row's version (read it first: it is ${version} now), so this change never replaces a newer edit`,
    );
  }
  if (version === seen) return seen;
  throw new ApiProblemError(
    409,
    "version_conflict",
    `Someone changed this row (it is now at version ${version}). Reload it and apply your change again`,
  );
}
