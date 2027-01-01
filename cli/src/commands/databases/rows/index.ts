import type { Command } from "../../../types";
import { databasesRowsAdd } from "./add";
import { databasesRowsArchive } from "./archive";
import { databasesRowsGet } from "./get";
import { databasesRowsList } from "./list";
import { databasesRowsUpdate } from "./update";

/** The commands for the rows of a database, in the order the help lists them. */
export const DATABASE_ROWS_COMMANDS: readonly Command[] = [
  databasesRowsList,
  databasesRowsGet,
  databasesRowsAdd,
  databasesRowsUpdate,
  databasesRowsArchive,
];
