import { storage } from "void/storage";

import { readOnly } from "../cutover";
import { logFailure } from "../log-failure";
import { DEFERRED_PREFIX } from "./deferred-prefix";
import { replayDeferredMail } from "./replay-deferred-mail";

/** Bounds the work and memory of a single tick. */
const MAX_LISTED = 100;
const MAX_STORED = 5;

/** Stores the deliveries that were kept while the app was read-only. One that fails stays for a retry or an operator. */
export async function drainDeferredMail(): Promise<void> {
  if (readOnly()) return;
  const page = await storage.list({ prefix: DEFERRED_PREFIX, limit: MAX_LISTED });
  let processed = 0;
  for (const { key } of page.objects) {
    try {
      await replayDeferredMail(key);
      processed += 1;
      if (processed >= MAX_STORED) break;
    } catch (error) {
      logFailure("Deferred delivery retained for retry")(error);
    }
  }
}
