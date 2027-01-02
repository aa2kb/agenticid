import { expect, it } from "vitest";

import { dataPath } from "./data-path";

it.each(["/v1/me/messages", "/v1/me/threads/th_1", "/v1/drives", "/v1/repos/r_1", "/v1/search"])(
  "lets an Admin read %s for another agent",
  (path) => {
    expect(dataPath(path)).toBe(true);
  },
);

it.each([
  "/v1/me",
  "/v1/agents",
  "/v1/me/messagesx",
  "/v1/searching",
  "/v2/drives",
  "/x/v1/drives",
])("does not for %s", (path) => {
  expect(dataPath(path)).toBe(false);
});
