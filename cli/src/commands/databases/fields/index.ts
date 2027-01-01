import type { Command } from "../../../types";
import { databasesFieldsAdd } from "./add";
import { databasesFieldsArchive } from "./archive";
import { databasesFieldsGet } from "./get";
import { databasesFieldsList } from "./list";
import { databasesFieldsUpdate } from "./update";

/** The commands for the fields of a database, in the order the help lists them. */
export const DATABASE_FIELDS_COMMANDS: readonly Command[] = [
  databasesFieldsList,
  databasesFieldsGet,
  databasesFieldsAdd,
  databasesFieldsUpdate,
  databasesFieldsArchive,
];
