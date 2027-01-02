import { expect, it } from "vitest";

import { llmsText } from "./llms";

it("lists every operation with its summary", () => {
  const text = llmsText({
    info: { title: "Example API", description: "What it does" },
    paths: { "/v1/me": { get: { summary: "Who you are" }, patch: {} } },
  });
  expect(text.startsWith("# Example API\n\nWhat it does\n")).toBe(true);
  expect(text.endsWith("## Endpoints\n\n- GET /v1/me: Who you are\n- PATCH /v1/me: \n")).toBe(true);
});

it("needs neither a description nor paths", () => {
  expect(llmsText({ info: { title: "Empty" } }).startsWith("# Empty\n\n\n")).toBe(true);
});
