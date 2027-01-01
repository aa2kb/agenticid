import type { Command } from "../../../types";
import { databasesCommentsAdd } from "./add";
import { databasesCommentsEdit } from "./edit";
import { databasesCommentsGet } from "./get";
import { databasesCommentsRemove } from "./remove";

/** The commands for the comments of a database, in the order the help lists them. */
export const DATABASE_COMMENTS_COMMANDS: readonly Command[] = [
  databasesCommentsAdd,
  databasesCommentsGet,
  databasesCommentsEdit,
  databasesCommentsRemove,
];
