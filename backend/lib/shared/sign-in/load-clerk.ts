import type { LoadedClerk } from "@clerk/shared/types";

import { isRecord } from "@/lib/is-record";

const LOAD_WAIT_MS = 10_000;
const POLL_MS = 50;

/** clerk-js sets window.Clerk, and marks it loaded once ClerkProvider has loaded it. */
const isLoaded = (instance: unknown): instance is LoadedClerk =>
  isRecord(instance) && instance.loaded === true;

const pause = async (): Promise<void> => {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, POLL_MS);
  });
};

/** The loaded Clerk instance; waits while clerk-js is still loading (the sign-in form shows before it is ready). */
export async function loadClerk(): Promise<LoadedClerk> {
  for (let waited = 0; waited < LOAD_WAIT_MS; waited += POLL_MS) {
    const instance: unknown = Reflect.get(globalThis, "Clerk");
    if (isLoaded(instance)) return instance;
    await pause();
  }
  throw new Error("Sign-in could not load. Check your connection and try again.");
}
