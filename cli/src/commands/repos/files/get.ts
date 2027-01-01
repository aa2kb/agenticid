import type { RepositoryFile } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { readText } from "../../../flags/read-text";
import { showAnswer } from "../../../output/show-answer";
import { REPO_ARGUMENT, VERSION_FLAG } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

function describeFile({ path, size, encoding, content }: RepositoryFile): string {
  if (content === null) return `${path} is ${size} bytes: clone the repository to read it\n`;
  if (encoding === "base64") {
    return `${path} is binary, ${size} bytes (use --json for its base64)\n`;
  }
  return content;
}

/** `agenticid repos files get`. */
export const reposFilesGet: Command = {
  path: ["repos", "files", "get"],
  summary: "Print a file (Read)",
  example: "agenticid repos files get rp_abc123 README.md",
  positionals: [
    REPO_ARGUMENT,
    { name: "path", description: "The file, like src/index.ts", required: true },
  ],
  flags: [VERSION_FLAG],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/repos/{id}/file", {
      path: { id: readArgument(context, 0) },
      query: { path: readArgument(context, 1), ref: readText(context, "ref") },
    });
    showAnswer(context, answer, () => describeFile(answer.file));
  },
};
