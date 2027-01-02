import { describe, expect, it } from "vitest";

import { checkSnippet } from "./check-snippet.ts";

describe("checkSnippet", () => {
  it("accepts the words of the mail", () => {
    expect(checkSnippet([{ snippet: "Code 1234 & done" }])).toBe(
      "PASS: HTML mail indexed as its words only",
    );
  });

  it.each([
    { rows: [{ snippet: "p{} x() Code 1234 & done" }], shown: "p{} x() Code 1234 & done" },
    { rows: [{ snippet: null }], shown: "-" },
    { rows: [], shown: "-" },
  ])("refuses '$shown'", ({ rows, shown }) => {
    expect(() => checkSnippet(rows)).toThrow(`FAIL: HTML snippet is '${shown}'`);
  });
});
