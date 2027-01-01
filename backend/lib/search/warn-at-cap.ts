import { logger } from "void/log";

/** Says in the log that an index is full, so its older items are not found. */
export function warnAtCap(what: string, found: number, maxDocs: number): void {
  if (found < maxDocs) return;
  logger.warn(
    `Search: the ${what} index reached its cap of ${maxDocs}; older items are not searchable`,
  );
}
