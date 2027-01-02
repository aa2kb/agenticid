import { expect, it } from "vitest";

import { operationKeys } from "./operation-keys";

it("names every operation and leaves out the other fields of a path", () => {
  const paths = { "/v1/me": { parameters: [], get: {}, patch: {} }, "/v1/agents": { post: {} } };
  expect(operationKeys({ paths })).toEqual(["GET /v1/me", "PATCH /v1/me", "POST /v1/agents"]);
  expect(operationKeys({})).toEqual([]);
});
