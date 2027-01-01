import { requestFile } from "../../api/request-file";
import { writeOperationRequest } from "../../api/write-operation-request";
import { readArgument } from "../../flags/read-argument";
import { readFilledText } from "../../flags/read-filled-text";
import { readText } from "../../flags/read-text";
import { requireText } from "../../flags/require-text";
import { REPO_ARGUMENT, VERSION_FLAG } from "../../repos/repository-arguments";
import type { Command } from "../../types";

/** `agenticid repos download`. */
export const reposDownload: Command = {
  path: ["repos", "download"],
  summary: "Stream a repository file to disk, including files above the JSON preview limit",
  example: "agenticid repos download rp_abc123 --path README.md --out README.md",
  positionals: [REPO_ARGUMENT],
  flags: [
    VERSION_FLAG,
    { name: "path", type: "string", description: "File path" },
    { name: "out", type: "string", description: "Destination file" },
    { name: "range", type: "string", description: "Byte range, for example bytes=0-1023" },
  ],
  run: async (context) => {
    const out = requireText(context, "out");
    const range = readFilledText(context, "range");
    const file = writeOperationRequest("GET /v1/repos/{id}/content", {
      path: { id: readArgument(context, 0) },
      query: { path: requireText(context, "path"), ref: readText(context, "ref") },
    });
    const headers = range === undefined ? undefined : { range };
    await context.io.writeFile(out, await requestFile(context, { ...file, headers }));
    context.io.out(`${JSON.stringify({ file: out })}\n`);
  },
};
