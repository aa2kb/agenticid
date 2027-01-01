import { expect, it } from "vitest";

import { literalLookup } from "./literal-lookup";
import { splitQuery } from "./split-query";

it("takes a typed scope out of the query", () => {
  expect(splitQuery("in:tasks late  invoices")).toEqual({ query: "late invoices", typed: "tasks" });
  expect(splitQuery("late in:drive/dr_1")).toEqual({ query: "late", typed: "drive/dr_1" });
  expect(splitQuery("built in: Dubai")).toEqual({ query: "built in: Dubai", typed: null });
});

it("looks up a code as it is written and a question by meaning", () => {
  expect(literalLookup("INV-2041")).toBe("inv-2041");
  expect(literalLookup("invoice 2041")).toBeNull();
  expect(literalLookup("invoice")).toBeNull();
});
