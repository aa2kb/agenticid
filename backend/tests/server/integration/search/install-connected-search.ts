import { searchIndexes } from "@schema";
import { db } from "void/db";

import { connectedBackend } from "../../../support/connected-backend";
import type { ConnectedDouble } from "../../../support/connected-backend";
import { memoryD1 } from "../../../support/memory-d1";
import { installDatabases, installMemoryDrive, installSearch } from "../../../support/stores";

/** Isolate each connected-source test from the previous search registry and stores. */
export async function installConnectedSearch(): Promise<ConnectedDouble> {
  await db.delete(searchIndexes);
  installDatabases(memoryD1());
  installMemoryDrive();
  const backend = connectedBackend();
  installSearch(backend);
  return backend;
}
