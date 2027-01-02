import { ApiProblemError } from "../api/problem";
import type { Opened } from "./access";
import { configuredStore } from "./configured-store";
import { provision } from "./provision";
import type { DatabaseStore } from "./store";

export type Ready = { store: DatabaseStore; uuid: string; opened: Opened };

/** A database whose D1 exists and whose schema is installed (provisioning it first when needed). For every data operation. */
export async function ready(opened: Opened): Promise<Ready> {
  const store = configuredStore();
  const { instance: known } = opened;
  const isReady = known.status === "ready" && known.d1Uuid !== null;
  const instance = isReady ? known : await provision(known);
  if (!instance.d1Uuid) {
    throw new ApiProblemError(
      503,
      "database_not_ready",
      "The database is not ready yet. Try again",
    );
  }
  return { store, uuid: instance.d1Uuid, opened: { ...opened, instance } };
}
