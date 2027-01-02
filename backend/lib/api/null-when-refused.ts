import { logFailure } from "../log-failure";
import { ApiProblemError } from "./problem";

const log = logFailure("An item could not be looked up");

/** For `.catch` on a lookup whose item may be gone or closed to the asker: null, and a log line for any other failure. */
export const nullWhenRefused = (error: unknown): null =>
  error instanceof ApiProblemError ? null : log(error);
