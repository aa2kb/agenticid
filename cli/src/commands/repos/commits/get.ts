import type { RepositoryCommitDetail } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import { writeDate } from "../../../output/write-date";
import { REPO_ARGUMENT } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

const WIDTH = 9;

function describeCommit(commit: RepositoryCommitDetail): string {
  const { sha, author, authoredAt, message, changes, changesTruncated } = commit;
  const files = changes.map(({ change, path }) => `${change.padEnd(WIDTH)}${path}`).join("\n");
  return [
    `commit ${sha}`,
    `Author  ${author.name} <${author.email}>`,
    `Date    ${writeDate(authoredAt)}`,
    "",
    message.trim(),
    "",
    `${files}${changesTruncated ? "\n(more files not shown)" : ""}\n`,
  ].join("\n");
}

/** `agenticid repos commits get`. */
export const reposCommitsGet: Command = {
  path: ["repos", "commits", "get"],
  summary: "One commit (Read)",
  example: "agenticid repos commits get rp_abc123 0123456789abcdef0123456789abcdef01234567",
  positionals: [
    REPO_ARGUMENT,
    { name: "sha", description: "The full 40 character commit id", required: true },
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0), sha: readArgument(context, 1) };
    const answer = await request(context, "GET /v1/repos/{id}/commits/{sha}", { path });
    showAnswer(context, answer, () => describeCommit(answer.commit));
  },
};
