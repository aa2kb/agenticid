import { expect } from "vitest";
import { z } from "zod";

import { databaseOutput as output } from "../../../../../support/database-output";
import type { RowsIn } from "../databases-surface";
import type { Stage } from "./stage";

const sort = "units__integer";

const QUERIES: readonly [step: string, query: RowsIn][] = [
  ["rows sorted", { sort }],
  [
    "rows sorted descending, selected fields",
    { sort: "-units__integer", fields: ["units__integer", "status__select"] },
  ],
  ["rows filtered", { sort, filter: ["units__integer:gte:8", "status__select:eq:new"] }],
  [
    "rows filtered with in",
    { sort, filter: ["status__select:in:shipped,new", "units__integer:gt:10"] },
  ],
  [
    "rows filtered with contains and notempty",
    { sort, filter: ["note__text:contains:bulk", "note__text:notempty"] },
  ],
  ["rows filtered on empty", { sort, filter: ["note__text:empty"] }],
  ["rows filtered on a checkbox", { sort, filter: ["shipped__checkbox:eq:true"] }],
  ["rows searched", { q: "globex" }],
];

const REFUSED_QUERIES: readonly [step: string, query: RowsIn, code: string][] = [
  ["denied: bad cursor", { cursor: "garbage" }, "invalid_cursor"],
  ["denied: bad filter operator", { filter: ["units__integer:near:3"] }, "invalid_filter"],
  ["denied: filter on a bare key", { filter: ["units:eq:3"] }, "invalid_field_key"],
  ["denied: sort on an unknown field", { sort: "nothing__text" }, "invalid_field_key"],
  ["denied: unknown field in fields", { fields: ["nothing__text"] }, "invalid_field_key"],
  ["denied: limit too large", { limit: 500 }, "invalid_request"],
];

async function followPages({ surface, world, run, orders }: Stage): Promise<void> {
  const page = { sort, limit: 2 };
  const first = output.rows(await run("rows page 1", surface.rows(world.ann, orders, page)));
  expect(first.next).toEqual(expect.any(String));
  expect(first.total).toBe(5);
  const second = { ...page, cursor: z.string().parse(first.next) };
  const { next } = output.rows(await run("rows page 2", surface.rows(world.ann, orders, second)));
  const third = { ...page, cursor: z.string().parse(next) };
  await run("rows page 3", surface.rows(world.ann, orders, third));
}

/** Sorting, filtering, searching and paging rows. */
export async function rowQuerySteps(stage: Stage): Promise<void> {
  const { surface, world, run, orders } = stage;
  for (const [step, query] of QUERIES) await run(step, surface.rows(world.ann, orders, query));
  await followPages(stage);
  for (const [step, query, code] of REFUSED_QUERIES) {
    await run(step, surface.rows(world.ann, orders, query), code);
  }
}
