import { setTimeout as sleep } from "node:timers/promises";

import { CheckFailureError } from "./check-failure-error.ts";

const PAUSE_MS = 1000;

/** Asks once. Returns why the address is not ready, or nothing when it is. */
async function findProblem(url: string): Promise<Error | undefined> {
  try {
    const { ok, status } = await fetch(url);
    return ok ? undefined : new Error(`The Worker answered ${status}`);
  } catch (error) {
    return new Error("The Worker did not answer", { cause: error });
  }
}

/** Asks the address until it answers, one second apart. */
export async function waitUntilReady(
  url: string,
  { retries, pauseMs = PAUSE_MS }: { retries: number; pauseMs?: number },
): Promise<void> {
  const problem = await findProblem(url);
  if (!problem) return;
  if (retries === 0) {
    throw new CheckFailureError("", { isWorkerFailure: true, cause: problem });
  }
  await sleep(pauseMs);
  await waitUntilReady(url, { retries: retries - 1, pauseMs });
}
