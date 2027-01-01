import { DATABASE_ARGUMENT, TABLE_ARGUMENT } from "../../../databases/database-arguments";
import { drawRows } from "../../../databases/draw-rows";
import { readRows } from "../../../databases/read-rows";
import { CURSOR_FLAG } from "../../../flags/page-flags";
import { describeNextPage } from "../../../output/describe-next-page";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

const FILTER_HELP =
  "Keep rows matching <full key>:<operator>[:<value>] (repeat the flag). Operators: eq, neq, gt, gte, lt, lte, contains, in (values separated by commas), empty, notempty";

/** `agenticid databases rows list`. */
export const databasesRowsList: Command = {
  path: ["databases", "rows", "list"],
  summary: "List a table's rows, with search, filters, sorting and paging",
  example:
    "agenticid databases rows list dbs_abc123 orders --filter units__integer:gte:10 --sort -created_at --limit 20",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [
    {
      name: "limit",
      type: "number",
      description: "How many per page (default 50, at most 200)",
    },
    CURSOR_FLAG,
    {
      name: "search",
      short: "q",
      type: "string",
      description: "Keep rows whose text fields contain this (up to 100 characters)",
    },
    {
      name: "sort",
      type: "string",
      description: "A full field key, created_at or updated_at; a leading `-` sorts descending",
    },
    { name: "filter", type: "repeat", description: FILTER_HELP },
    { name: "fields", type: "list", description: "Only these full keys (comma-separated)" },
    { name: "archived", type: "boolean", description: "List archived rows instead" },
    { name: "all", type: "boolean", description: "Follow the cursors and return every page" },
  ],
  auth: true,
  run: async (context) => {
    const answer = await readRows(context);
    showAnswer(context, answer, () => {
      const total = answer.total === null ? "" : `${answer.total} matching\n`;
      return drawRows(answer.rows) + total + describeNextPage(answer);
    });
  },
};
