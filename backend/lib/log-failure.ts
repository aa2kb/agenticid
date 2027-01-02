import { logger } from "void/log";

import { errorKind } from "./error-kind";
import { errorPlace } from "./error-place";

function logErrorKind(message: string, level: "warn" | "error", error: unknown): null {
  const place = level === "error" ? { at: errorPlace(error) } : {};
  logger[level](message, { error: errorKind(error), ...place });
  return null;
}

/**
 * For work that may fail without stopping the rest: writes the failure to the log and answers null. Pass it to `.catch`, or call it
 * with the error in a `catch` block. An "error" also names its place in the code.
 */
export const logFailure =
  (message: string, level: "warn" | "error" = "warn") =>
  (error: unknown): null =>
    logErrorKind(message, level, error);
