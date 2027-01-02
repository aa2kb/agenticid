import { expect, it } from "vitest";

import { blocksWrite } from "./blocks-write";

it.each([
  ["GET", "/v1/tasks"],
  ["HEAD", "/v1/tasks"],
  ["OPTIONS", "/v1/tasks"],
  ["POST", "/mcp"],
  ["POST", "/git/team/site/git-upload-pack"],
])("lets %s %s through", (method, path) => {
  expect(blocksWrite(method, path)).toBe(false);
});

it.each([
  ["POST", "/v1/tasks"],
  ["PUT", "/mcp"],
  ["DELETE", "/git/team/site/git-upload-pack"],
  ["POST", "/git/team/site/git-receive-pack"],
  ["POST", "/v1/git-upload-pack"],
  ["get", "/v1/tasks"],
])("stops %s %s", (method, path) => {
  expect(blocksWrite(method, path)).toBe(true);
});
