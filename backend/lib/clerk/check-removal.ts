import { logger } from "void/log";

/** This many records may always go at once. */
const ALWAYS_ALLOWED = 1;
/** More than this at once is never normal. */
const MOST_ALLOWED = 3;
/** In between, at most one in this many records may go. */
const SHARE = 4;

/** Stops a snapshot that would remove unusually many records, which more likely means that Clerk answered wrongly. */
export function checkRemoval(removed: number, total: number): void {
  if (removed > MOST_ALLOWED || (removed > ALWAYS_ALLOWED && removed * SHARE > total)) {
    logger.warn("Clerk reconciliation stopped for review", { removed, total });
    throw new Error("Unusual deletion count");
  }
}
