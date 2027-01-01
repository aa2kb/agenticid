import { expect, it } from "vitest";

import { decodeUtf8 } from "./decode-utf8";

const marked = new Uint8Array([239, 187, 191, 97]);

it("reads text and answers null for other bytes", () => {
  expect(decodeUtf8(new TextEncoder().encode("héé"), { keepMark: false })).toBe("héé");
  expect(decodeUtf8(new Uint8Array([255, 254]), { keepMark: false })).toBeNull();
});

it("keeps the byte order mark only when asked to", () => {
  expect(decodeUtf8(marked, { keepMark: true })).toBe("\uFEFFa");
  expect(decodeUtf8(marked, { keepMark: false })).toBe("a");
});
