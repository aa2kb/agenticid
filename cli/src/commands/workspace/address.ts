import type { Command } from "../../types";
import { callWorkspace } from "../../workspace/call-workspace";

/** `agenticid workspace address`. */
export const workspaceAddress: Command = {
  path: ["workspace", "address"],
  summary: "Show the workspace mail suffix and next allowed change",
  example: "agenticid workspace address",
  positionals: [],
  flags: [],
  run: async (context) => callWorkspace(context, "address"),
};
