import { requestFile } from "../../api/request-file";
import { readArgument } from "../../flags/read-argument";
import { requireText } from "../../flags/require-text";
import { textFlag } from "../../flags/text-flag";
import { writeJson } from "../../output/write-json";
import type { Command } from "../../types";

/** `agenticid workspace logo`. */
export const workspaceLogo: Command = {
  path: ["workspace", "logo"],
  summary: "Save a published logo using the last segment of its URL",
  example: "agenticid workspace logo <token> --out logo.svg",
  positionals: [{ name: "token", description: "Current logo link token", required: true }],
  flags: [textFlag("out", "Destination file")],
  run: async (context) => {
    const file = requireText(context, "out");
    const path = `/v1/workspace/logo/${encodeURIComponent(readArgument(context, 0))}`;
    const bytes = await requestFile(context, { method: "GET", path, key: null });
    await context.io.writeFile(file, bytes);
    context.io.out(writeJson({ file }));
  },
};
