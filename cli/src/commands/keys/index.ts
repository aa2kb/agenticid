import type { Command } from "../../types";
import { keysCreate } from "./create";
import { keysList } from "./list";
import { keysRevoke } from "./revoke";
import { keysRotate } from "./rotate";

/** The `keys` commands, in the order the help lists them. */
export const KEYS_COMMANDS: readonly Command[] = [keysCreate, keysList, keysRotate, keysRevoke];
