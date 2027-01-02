import { expect, it } from "vitest";

import { agentsStart } from "./agents-start";

it("opens on every team, as cards and without a search by default", () => {
  const start = { team: null, view: "cards", q: "" };
  expect(agentsStart({})).toEqual(start);
  expect(agentsStart({ team: "", view: "grid", q: "" })).toEqual(start);
});

it("opens where the address says", () => {
  const start = { team: "tm_1", view: "list", q: "ada" };
  expect(agentsStart(start)).toEqual(start);
});
