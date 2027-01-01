import { createCollector } from "@/server/search/collect";
import { localBackend } from "@/server/search/local";
import type { LocalBackend } from "@/server/search/local";

import { memoryD1 } from "../../../support/memory-d1";
import { installDatabases, installMemoryDrive, installSearch } from "../../../support/stores";

/** Give each local search case an empty Drive, database and instant index. */
export function installLocalSearch(): LocalBackend {
  installDatabases(memoryD1());
  installMemoryDrive();
  const backend = localBackend(createCollector(), 0);
  installSearch(backend);
  return backend;
}
