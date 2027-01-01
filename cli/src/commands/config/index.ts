import type { Command } from "../../types";
import { loginCommand } from "../login";
import { logoutCommand } from "../logout";
import { configImport } from "./import";
import { configList } from "./list";
import { configUse } from "./use";

/** The commands for signing in and the saved sign-ins, in the order the help lists them. */
export const CONFIG_COMMANDS: readonly Command[] = [
  loginCommand,
  logoutCommand,
  configList,
  configUse,
  configImport,
];
