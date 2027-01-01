import { logger } from "void/log";

import { errorKind } from "./error-kind";

function logErrorKind(message: string, level: "warn" | "error", error: unknown): null {
  logger[level](message, { error: errorKind(error) });
  return null;
}

/**
 * For work that may fail without stopping the rest: writes the failure to the log and answers null. Pass it to `.catch`, or call it
 * with the error in a `catch` block.
 */
export const logFailure =
  (message: string, level: "warn" | "error" = "warn") =>
  (error: unknown): null =>
    logErrorKind(message, level, error);
