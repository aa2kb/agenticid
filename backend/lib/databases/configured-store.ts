import { ApiProblemError } from "../api/problem";
import { databaseStore } from "./current-store";
import type { DatabaseStore } from "./store";

/** The store of this deployment; a 503 when databases are not configured on it. */
export function configuredStore(): DatabaseStore {
  const store = databaseStore();
  if (store) return store;
  throw new ApiProblemError(
    503,
    "databases_unavailable",
    "Databases are not configured on this server",
  );
}
