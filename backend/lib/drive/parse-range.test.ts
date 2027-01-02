import { expect, it } from "vitest";

import { parseRange } from "./parse-range";

const SIZE = 100;

it("reads nothing into a header that is absent or not about bytes", () => {
  for (const header of [undefined, null, "", "  ", "items=0-1"]) {
    expect(parseRange(header, SIZE)).toBeNull();
  }
});

it("stays inside the file", () => {
  expect(parseRange(" bytes=10-19 ", SIZE)).toEqual({ start: 10, end: 19 });
  expect(parseRange("bytes=99-", SIZE)).toEqual({ start: 99, end: 99 });
  expect(parseRange("bytes=-500", SIZE)).toEqual({ start: 0, end: 99 });
});

it("refuses a range it cannot serve", () => {
  const headers = ["bytes=", "bytes=-", "bytes=-0", "bytes=100-", "bytes=9-3", "bytes=0-1,4-5"];
  for (const header of headers) expect(parseRange(header, SIZE)).toBe("invalid");
  expect(parseRange("bytes=0-", 0)).toBe("invalid");
});
