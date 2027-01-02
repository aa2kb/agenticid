import { expect, it } from "vitest";

import { searchStart } from "./search-start";

it("opens empty without a query and a scope", () => {
  expect(searchStart({})).toEqual({ q: "", scope: "" });
});

it("takes the query and the scope, cut to their limits", () => {
  expect(searchStart({ q: "invoice", in: "drive" })).toEqual({ q: "invoice", scope: "drive" });
  const long = searchStart({ q: "a".repeat(201), in: "b".repeat(601) });
  expect(long).toEqual({ q: "a".repeat(200), scope: "b".repeat(600) });
});
