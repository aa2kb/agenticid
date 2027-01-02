/**
 * Runs the built Worker on this machine with an isolated PostgreSQL database on the local test server.
 * No external mail or remote storage. Only the database it created is removed.
 *
 *   TEST_POSTGRES_URL=postgresql://…@127.0.0.1/… node scripts/local-mail-test/start.ts
 */
import { constants } from "node:os";

import { reportFailure } from "./report-failure.ts";
import { runMailTest } from "./run-mail-test.ts";

const SIGNAL_EXIT_BASE = 128;
const cleanup = new AsyncDisposableStack();

/** Cleans up as after a normal run, then ends with the exit code of the signal. */
async function stopOnSignal(signal: "SIGINT" | "SIGTERM"): Promise<void> {
  try {
    await cleanup.disposeAsync();
  } finally {
    process.exit(SIGNAL_EXIT_BASE + constants.signals[signal]);
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void stopOnSignal(signal);
  });
}

try {
  await runMailTest(process.env, cleanup);
} catch (error) {
  reportFailure(error);
  process.exitCode = 1;
} finally {
  await cleanup.disposeAsync();
}
