import type { Command } from "../../types";
import { tasksCreate } from "./create";
import { tasksDelete } from "./delete";
import { tasksDone } from "./done";
import { tasksGet } from "./get";
import { tasksList } from "./list";
import { tasksListsCreate } from "./lists/create";
import { tasksListsDelete } from "./lists/delete";
import { tasksListsGet } from "./lists/get";
import { tasksListsList } from "./lists/list";
import { tasksListsUpdate } from "./lists/update";
import { tasksReopen } from "./reopen";
import { tasksTeams } from "./teams";
import { tasksUpdate } from "./update";

/** The `tasks` commands, in the order the help lists them. */
export const TASKS_COMMANDS: readonly Command[] = [
  tasksListsList,
  tasksListsGet,
  tasksListsCreate,
  tasksListsUpdate,
  tasksListsDelete,
  tasksTeams,
  tasksList,
  tasksGet,
  tasksCreate,
  tasksUpdate,
  tasksDone,
  tasksReopen,
  tasksDelete,
];
