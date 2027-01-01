import type { Command } from "../../types";
import { itemsCommentsAdd } from "./comments/add";
import { itemsCommentsEdit } from "./comments/edit";
import { itemsCommentsList } from "./comments/list";
import { itemsCommentsRemove } from "./comments/remove";
import { itemsResolve } from "./resolve";

/** The `items` commands, in the order the help lists them. */
export const ITEMS_COMMANDS: readonly Command[] = [
  itemsResolve,
  itemsCommentsList,
  itemsCommentsAdd,
  itemsCommentsEdit,
  itemsCommentsRemove,
];
