import type { SearchResult } from "@/lib/api/operations";

import { request } from "../api/request";
import { readPage } from "../flags/read-page";
import { readText } from "../flags/read-text";
import { usageError } from "../flags/usage-error";
import { clipText } from "../output/clip-text";
import { describeNextPage } from "../output/describe-next-page";
import { drawTable } from "../output/draw-table";
import { showAnswer } from "../output/show-answer";
import { writeTime } from "../output/write-time";
import type { Command } from "../types";

const TITLE_LENGTH = 40;
const HEADER = ["TYPE", "TITLE", "IN", "CHANGED", "LINK"];

function drawResult({ typeLabel, title, path, date, url }: SearchResult): string[] {
  const place = path.map(({ label }) => label).join(" > ");
  const changed = date === null ? "" : writeTime(date);
  return [typeLabel, clipText(title, TITLE_LENGTH), clipText(place, TITLE_LENGTH), changed, url];
}

function drawResults(results: readonly SearchResult[]): string {
  if (results.length === 0) return "No results\n";
  const rows = results.map((result) => drawResult(result));
  const snippets = results.map(
    ({ title, snippet }) => `\n${clipText(title, TITLE_LENGTH)}: ${snippet}`,
  );
  return `${drawTable(rows, HEADER)}${snippets.join("")}\n`;
}

/** `agenticid search`. */
export const searchCommand: Command = {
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
  run: async (context) => {
    const text = (context.parsed.positionals[0] ?? "").trim();
    if (text === "") throw usageError("Give something to search for");
    const answer = await request(context, "GET /v1/search", {
      query: { query: text, scope: readText(context, "in"), ...readPage(context) },
    });
    showAnswer(context, answer, () => {
      const results = drawResults(answer.results);
      return `Searching ${answer.scope.label}\n${results}${describeNextPage(answer)}`;
    });
  },
};
