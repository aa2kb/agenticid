import { ApiProblemError } from "../api/problem";
import type { BucketStore } from "./bucket-store";
import { bucketStore } from "./current-store";

/** The store of this deployment; a 503 when drive storage is not configured on it. */
export function configuredStore(): BucketStore {
  const store = bucketStore();
  if (store) return store;
  const message = "Drive storage is not configured on this server";
  throw new ApiProblemError(503, "storage_unavailable", message);
}
