import { ApiProblemError } from "../api/problem";

/**
 * A definition edit must say which version of it the caller saw (`updatedAt` as read). Missing: 428; another edit in
 * between: 409. Row writes use the row's `version` the same way (update-row.ts).
 */
export function checkSeen(
  subject: "table" | "field",
  current: number | undefined,
  seen: number | undefined,
): void {
  if (seen === undefined) {
    throw new ApiProblemError(
      428,
      "version_required",
      `Send updatedAt as you read it, so this change never replaces a newer edit of the ${subject}. Read it again to get it`,
    );
  }
  const changedAt = current ?? 0;
  if (changedAt === seen) return;
  throw new ApiProblemError(
    409,
    "version_conflict",
    `Someone changed this ${subject} (it was last changed at ${changedAt}, you had ${seen}). Reload it and apply your change again`,
  );
}
