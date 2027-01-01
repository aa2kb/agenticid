import { env } from "void/env";

import { restStore } from "./customer-d1";
import type { DatabaseStore } from "./store";

/**
 * The configured store for a few databases already looked up and authorized, with a limit on how long an answer may take.
 * Tests replace this function (tests/support/stores.ts).
 */
export function pageStore(uuids: ReadonlySet<string>, timeoutMs: number): DatabaseStore | null {
  if (!env.D1_ACCOUNT_ID || !env.D1_API_TOKEN || uuids.size === 0) return null;
  return restStore(
    { account: env.D1_ACCOUNT_ID, token: env.D1_API_TOKEN },
    (uuid) => uuids.has(uuid),
    AbortSignal.timeout(timeoutMs),
  );
}
