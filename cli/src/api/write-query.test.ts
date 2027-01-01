import { expect, it } from "vitest";

import { writeQuery } from "./write-query";

it("leaves out what is missing or empty", () => {
  expect(writeQuery({ q: "", limit: 20, cursor: undefined })).toBe("?limit=20");
  expect(writeQuery({ filter: [] })).toBe("");
});

it("sends each item of a list, so the API can refuse an empty one", () => {
  expect(writeQuery({ filter: ["a:eq:1", ""] })).toBe("?filter=a%3Aeq%3A1&filter=");
});
