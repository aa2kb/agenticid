import type { DatabaseRows } from "@/lib/api/operations";

import { request } from "../api/request";
import { isOn } from "../flags/is-on";
import { readList } from "../flags/read-list";
import { readNumber } from "../flags/read-number";
import { readText } from "../flags/read-text";
import type { Context } from "../types";
import { readTablePath } from "./read-table-path";

const MOST_PAGES = 10_000;

async function readOne(context: Context, cursor: string | undefined): Promise<DatabaseRows> {
  const fields = readList(context, "fields");
  return request(context, "GET /v1/databases/{id}/tables/{table}/rows", {
    path: readTablePath(context),
    query: {
      limit: readNumber(context, "limit"),
      cursor,
      q: readText(context, "search"),
      sort: readText(context, "sort"),
      filter: readList(context, "filter"),
      fields: fields.join(","),
      archived: isOn(context, "archived") ? "true" : undefined,
    },
  });
}

/** Adds the pages behind the last one, one after the other: each names the next. */
async function addPages(context: Context, pages: DatabaseRows[]): Promise<DatabaseRows[]> {
  const cursor = pages.at(-1)?.next ?? "";
  if (cursor === "" || pages.length >= MOST_PAGES) return pages;
  pages.push(await readOne(context, cursor));
  return addPages(context, pages);
}

function joinLabels(pages: readonly DatabaseRows[]): DatabaseRows["labels"] {
  const joined: DatabaseRows["labels"] = {};
  for (const [field, labels] of pages.flatMap((page) => Object.entries(page.labels))) {
    joined[field] = { ...joined[field], ...labels };
  }
  return joined;
}

/** Reads the rows a list asks for: one page, or every page with `--all`. */
export async function readRows(context: Context): Promise<DatabaseRows> {
  const first = await readOne(context, readText(context, "cursor"));
  if (!isOn(context, "all")) return first;
  const pages = await addPages(context, [first]);
  const rows = pages.flatMap((page) => page.rows);
  return { rows, next: null, total: first.total, labels: joinLabels(pages) };
}
