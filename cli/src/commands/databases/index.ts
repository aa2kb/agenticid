import type { Command } from "../../types";
import { databasesArchive } from "./archive";
import { databasesCandidates } from "./candidates";
import { DATABASE_COMMENTS_COMMANDS } from "./comments";
import { databasesCreate } from "./create";
import { DATABASE_FIELDS_COMMANDS } from "./fields";
import { databasesGet } from "./get";
import { DATABASE_GRANTS_COMMANDS } from "./grants";
import { databasesList } from "./list";
import { databasesNavigation } from "./navigation";
import { databasesOverview } from "./overview";
import { databasesProvision } from "./provision";
import { DATABASE_ROWS_COMMANDS } from "./rows";
import { DATABASE_TABLES_COMMANDS } from "./tables";
import { databasesTimeline } from "./timeline";
import { databasesUpdate } from "./update";
import { databasesUsage } from "./usage";

/** The `databases` commands, in the order the help lists them. */
export const DATABASES_COMMANDS: readonly Command[] = [
  databasesList,
  databasesNavigation,
  databasesCreate,
  databasesGet,
  databasesUpdate,
  databasesArchive,
  databasesProvision,
  databasesOverview,
  databasesUsage,
  ...DATABASE_TABLES_COMMANDS,
  ...DATABASE_FIELDS_COMMANDS,
  ...DATABASE_ROWS_COMMANDS,
  databasesTimeline,
  ...DATABASE_COMMENTS_COMMANDS,
  ...DATABASE_GRANTS_COMMANDS,
  databasesCandidates,
];
