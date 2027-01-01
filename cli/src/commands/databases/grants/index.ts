import type { Command } from "../../../types";
import { databasesGrantsGrant } from "./grant";
import { databasesGrantsList } from "./list";
import { databasesGrantsRevoke } from "./revoke";
import { databasesGrantsUpdate } from "./update";

/** The commands for the grants of a database, in the order the help lists them. */
export const DATABASE_GRANTS_COMMANDS: readonly Command[] = [
  databasesGrantsList,
  databasesGrantsGrant,
  databasesGrantsUpdate,
  databasesGrantsRevoke,
];
