import { CheckFailureError } from "./check-failure-error.ts";

/** Prints why the test stopped: a failed check on standard output, anything else as an error. */
export function reportFailure(error: unknown): void {
  if (!(error instanceof CheckFailureError)) {
    console.error(error);
    return;
  }
  if (error.message !== "") console.log(error.message);
  if (error.isWorkerFailure) console.error("Worker check failed");
}
