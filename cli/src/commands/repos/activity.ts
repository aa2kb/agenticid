import type { RepositoryEvent } from "@/lib/api/operations";

import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { readPage } from "../../flags/read-page";
import { describeNextPage } from "../../output/describe-next-page";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import { LIMIT_FLAG, REPO_ARGUMENT } from "../../repos/repository-arguments";
import type { Command } from "../../types";

const TO_THE_MINUTE = 16;

function drawEvent({ at, title, actor, subject, detail }: RepositoryEvent): string[] {
  const when = at.replace("T", " ").slice(0, TO_THE_MINUTE);
  const about = [subject?.name ?? "", detail].filter((text) => text !== "");
  return [when, title, actor.name, about.join(" · ")];
}

/** `agenticid repos activity`. */
export const reposActivity: Command = {
  path: ["repos", "activity"],
  summary: "What happened to a repository, as far as you may see it",
  example: "agenticid repos activity rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [
    LIMIT_FLAG,
    { name: "cursor", type: "string", description: "The `next` value of the previous page" },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/repos/{id}/activity", {
      path: { id: readArgument(context, 0) },
      query: readPage(context),
    });
    showAnswer(context, answer, () => {
      const rows = answer.events.map((event) => drawEvent(event));
      const header = ["WHEN", "WHAT", "BY", "ABOUT"];
      return drawList({ rows, header, empty: "Nothing yet" }) + describeNextPage(answer);
    });
  },
};
