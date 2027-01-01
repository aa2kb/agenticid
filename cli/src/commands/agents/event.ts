import type { ActivityEvent } from "@/lib/api/operations";

import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { drawCard } from "../../output/draw-card";
import { showAnswer } from "../../output/show-answer";
import { writeJson } from "../../output/write-json";
import { writeTime } from "../../output/write-time";
import { AGENT_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

function describeEvent(event: ActivityEvent): string {
  return drawCard({
    heading: event.title,
    fields: [
      ["When", writeTime(event.at)],
      ["Type", `${event.type} (${event.action})`],
      ["By", event.actor?.name ?? "system"],
      ["Source", event.source ?? "not available to you"],
    ],
  });
}

/** `agenticid agents event`. */
export const agentsEvent: Command = {
  path: ["agents", "event"],
  summary:
    "Show the details of one activity event, with the link to its source when you may open it",
  example: "agenticid agents event ada email:msg_abc123",
  positionals: [
    AGENT_ARGUMENT,
    { name: "eventId", description: "Event id from `agents activity`", required: true },
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/agents/{id}/activity/{eventId}", {
      path: { id: readArgument(context, 0), eventId: readArgument(context, 1) },
    });
    const { event } = answer;
    showAnswer(context, answer, () => describeEvent(event) + writeJson(event.detail));
  },
};
