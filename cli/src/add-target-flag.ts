import { canTarget } from "./can-target";
import type { Command, Flag } from "./types";

/** `--agent` on a command that reads: whose data to read. */
const TARGET_FLAG: Flag = {
  name: "agent",
  type: "string",
  description: "Read for agent id or slug (Admin for another agent)",
};

/** Gives a command that reads the --agent flag. */
export function addTargetFlag(command: Command): Command {
  return canTarget(command.path) ? { ...command, flags: [...command.flags, TARGET_FLAG] } : command;
}
