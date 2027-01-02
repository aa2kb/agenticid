import { expect, it } from "vitest";

import { completeListing } from "./complete-listing";

const records = (count: number): { id: string }[] =>
  Array.from({ length: count }, (_, index) => ({ id: `id_${index}` }));

it("reads every page", async () => {
  const all = records(250);
  const offsets: number[] = [];
  const found = await completeListing(async (offset) => {
    offsets.push(offset);
    return { data: all.slice(offset, offset + 100), totalCount: all.length };
  });
  expect([...found.values()]).toEqual(all);
  expect(offsets).toEqual([0, 100, 200]);
});

it("accepts an empty listing", async () => {
  await expect(completeListing(async () => ({ data: [], totalCount: 0 }))).resolves.toEqual(
    new Map(),
  );
});

it.each([
  ["a short page", async () => ({ data: records(2), totalCount: 3 })],
  ["an impossible total", async () => ({ data: [], totalCount: Number.NaN })],
  [
    "a total that changes",
    async (offset: number) => ({
      data: records(200).slice(offset, offset + 100),
      totalCount: offset === 0 ? 200 : 199,
    }),
  ],
])("refuses %s", async (_, readPage) => {
  await expect(completeListing(readPage)).rejects.toThrow("Incomplete directory");
});

it.each([
  ["a repeated record", [{ id: "one" }, { id: "one" }]],
  ["a record without an id", [{ id: "one" }, { id: "" }]],
])("refuses %s", async (_, data) => {
  await expect(completeListing(async () => ({ data, totalCount: 2 }))).rejects.toThrow(
    "Duplicate directory page",
  );
});
