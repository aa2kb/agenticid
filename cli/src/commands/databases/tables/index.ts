import type { Command } from "../../../types";
import { databasesTablesArchive } from "./archive";
import { databasesTablesCreate } from "./create";
import { databasesTablesGet } from "./get";
import { databasesTablesList } from "./list";
import { databasesTablesUpdate } from "./update";

/** The commands for the tables of a database, in the order the help lists them. */
export const DATABASE_TABLES_COMMANDS: readonly Command[] = [
  databasesTablesList,
  databasesTablesGet,
  databasesTablesCreate,
  databasesTablesUpdate,
  databasesTablesArchive,
];
