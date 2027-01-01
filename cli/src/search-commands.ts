/**
 * `agenticid search`: workspace search , the command of GET /v1/search.
 * The same query, scope, limit and cursor as the API and the MCP tool; `--json` prints the API's answer as it is.
 */
import { num, pos, query, show, str } from "./helpers";
import type { Json } from "./helpers";
import { clip, table, when } from "./render";
import { CliError, EXIT } from "./types";
import type { Command } from "./types";

export const searchCommands: Command[] = [
  {
    path: ["search"],
    summary:
      "Search drive files, mail, database rows, tasks, calendar events and agents you may open, by keyword and meaning",
    example: 'agenticid search "invoice from March" --in drive --limit 10',
    positionals: [
      {
        name: "query",
        description: "What to look for. Quote it when it has spaces. A typed in:<scope> works too",
        required: true,
      },
    ],
    flags: [
      {
        name: "in",
        type: "string",
        description:
          "Where: all (default), drive, inbox, databases, tasks, calendar, agents, or the reference or link of a drive, folder, database, table, task list, calendar or inbox",
      },
      { name: "limit", type: "number", description: "Results per page (default 20, at most 50)" },
      {
        name: "cursor",
        type: "string",
        description: "`next` from the previous page of the same search",
      },
    ],
    auth: true,
    run: async (c) => {
      const text = pos(c, 0)?.trim();
      if (!text) throw new CliError("usage", "Give something to search for", EXIT.usage);
      const answer = (await c.call(
        "GET",
        `/v1/search${query({ query: text, scope: str(c, "in"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          `Searching ${answer.scope.label}\n${
            answer.results.length > 0
              ? `${
                  table(
                    answer.results.map((r: Json) => [
                      r.typeLabel,
                      clip(r.title, 40),
                      clip(r.path.map((p: Json) => p.label).join(" > "), 40),
                      r.date ? when(r.date) : "",
                      r.url,
                    ]),
                    ["TYPE", "TITLE", "IN", "CHANGED", "LINK"],
                  ) +
                  answer.results.map((r: Json) => `\n${clip(r.title, 40)}: ${r.snippet}`).join("")
                }\n`
              : "No results\n"
          }${answer.next ? `More: --cursor ${answer.next}\n` : ""}`,
      );
    },
  },
];
