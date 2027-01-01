import { expect, it } from "vitest";

import { signedIn } from "./signed-in";

it("reads who the console passed along", () => {
  const actor = { workspaceId: "ws_1" };
  expect(signedIn({ actor })).toEqual({ actor, caller: undefined });
});

it("finds nobody in any other environment", () => {
  const nobody = { actor: undefined, caller: undefined };
  expect(signedIn(null)).toEqual(nobody);
  expect(signedIn({ actor: null, caller: "x" })).toEqual(nobody);
});
