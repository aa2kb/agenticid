/** A comment written in the own timeline of a database row, changed through the item links of that row. */
import "./setup";
import { expect, it } from "vitest";

import { api, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { comments, posted } from "./discussion";
import { createdId, createRow } from "./fixtures";
import { refusalIn } from "./refusal";

const editThrough = async (who: Person, id: string, ref: string): Promise<string> =>
  refusalIn(await api(who, "PATCH", `/v1/items/comments/${id}`, { body: "Changed", ref }));

const removeThrough = async (who: Person, id: string, ref: string): Promise<string> =>
  refusalIn(await api(who, "DELETE", `/v1/items/comments/${id}?ref=${encodeURIComponent(ref)}`));

it("is changed and removed by its author through the row it was written in, and through no other", async () => {
  const { ann } = await seedWorld();
  const { id: database, row } = await createRow(ann);
  const rows = `/v1/databases/${database}/tables/requests/rows`;
  const second = await api(ann, "POST", rows, { data: { title__text: "B" } });
  const other = createdId(second.data, "row");
  const written = await api(ann, "POST", `${rows}/${row}/comments`, { body: "In the row" });
  const id = createdId(written.data, "comment");
  const refTo = (place: string): string => `row/${database}/requests/${place}`;

  expect(await editThrough(ann, id, refTo(other))).toBe("404 not_found: Not found");
  expect(await removeThrough(ann, id, refTo(other))).toBe("404 not_found: Not found");
  expect((await comments(ann, refTo(row))).data).toMatchObject({
    comments: [{ body: "In the row" }],
  });
  const changed = await api(ann, "PATCH", `/v1/items/comments/${id}`, {
    body: "Changed",
    ref: refTo(row),
  });
  expect(posted.parse(changed.data).comment).toMatchObject({ id, body: "Changed" });

  const ref = encodeURIComponent(refTo(row));
  const removal = await api(ann, "DELETE", `/v1/items/comments/${id}?ref=${ref}`);
  expect(removal.data).toEqual({ id, removed: true });
});
