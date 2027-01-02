/** The bucket store this deployment is configured for. Tests replace this module's function (tests/support/stores.ts). */
import { env } from "void/env";

import { bindingStore } from "./binding-store";
import type { BucketStore } from "./bucket-store";
import { s3Store } from "./s3-store";

/** The Worker's own binding, R2 over its S3 API, or null when neither is configured. */
export function bucketStore(): BucketStore | null {
  if (env.DRIVE_STORAGE_MODE === "binding") return bindingStore();
  if (env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY) {
    return s3Store(env.R2_ACCOUNT_ID, env.R2_ACCESS_KEY_ID, env.R2_SECRET_ACCESS_KEY);
  }
  return null;
}
