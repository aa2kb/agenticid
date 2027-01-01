import { writeQuery } from "../../api/write-query";
import { readArgument } from "../../flags/read-argument";
import { readNumber } from "../../flags/read-number";
import { readText } from "../../flags/read-text";
import { usageError } from "../../flags/usage-error";
import { writeJson } from "../../output/write-json";
import { checkMemberServer } from "../../sign-in/check-member-server";
import { readSessionToken } from "../../sign-in/read-session-token";
import type { Command } from "../../types";

/** `agenticid console read`. */
export const consoleRead: Command = {
  path: ["console", "read"],
  summary: "Read one workspace section using a member session",
  example: "agenticid console read audit --offset 25",
  positionals: [
    {
      name: "part",
      required: true,
      description:
        "counts, days, total, storage, busiest, activity, audit, domain, directory, org, agent, reports, people, keys or message",
    },
  ],
  flags: [
    { name: "offset", type: "number", description: "Rows to skip (pages of 25)" },
    { name: "slug", type: "string", description: "Agent for agent, reports or keys" },
    { name: "message", type: "string", description: "Message ID for message" },
  ],
  run: async (context) => {
    const part = readArgument(context, 0);
    if (!/^[a-z]+$/u.test(part)) throw usageError("Invalid section name");
    const key = readSessionToken(context);
    checkMemberServer(context);
    const query = writeQuery({
      offset: readNumber(context, "offset"),
      slug: readText(context, "slug"),
      message: readText(context, "message"),
    });
    const headers = { "x-console-part": part };
    const response = await context.send({
      method: "GET",
      path: `/api/console${query}`,
      key,
      headers,
    });
    const answer: unknown = await response.json();
    context.io.out(writeJson(answer));
  },
};
