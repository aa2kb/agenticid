import { writeQuery } from "../../api/write-query";
import { readArgument } from "../../flags/read-argument";
import type { Command } from "../../types";
import { callWorkspace } from "../../workspace/call-workspace";
import { SLUG_ARGUMENT } from "../../workspace/slug-argument";

/** `agenticid workspace check`. */
export const workspaceCheck: Command = {
  path: ["workspace", "check"],
  summary: "Check address availability and see the reason for a refusal",
  example: "agenticid workspace check acme-labs",
  positionals: [SLUG_ARGUMENT],
  flags: [],
  run: async (context) =>
    callWorkspace(context, `availability${writeQuery({ slug: readArgument(context, 0) })}`),
};
