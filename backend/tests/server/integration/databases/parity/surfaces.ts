import { apiDatabases } from "./api-surface";
import { cliDatabases } from "./cli-surface";
import type { DatabasesSurface } from "./databases-surface";

/** Both interfaces, the HTTP API first. */
export const databasesSurfaces: readonly DatabasesSurface[] = [apiDatabases, cliDatabases];
