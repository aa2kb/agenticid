import type { Command } from "../../types";
import { callWorkspace } from "../../workspace/call-workspace";

/** `agenticid workspace branding`. */
export const workspaceBranding: Command = {
  path: ["workspace", "branding"],
  summary: "Show the workspace header, colours and current logo URL",
  example: "agenticid workspace branding",
  positionals: [],
  flags: [],
  run: async (context) => callWorkspace(context, "branding"),
};
