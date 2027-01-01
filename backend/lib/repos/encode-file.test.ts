import { expect, it } from "vitest";

import { encodeFile } from "./encode-file";
import { FILE_ENCODINGS } from "./schemas";

const [TEXT, BASE64] = FILE_ENCODINGS;

it("returns text as it is, with its byte order mark", () => {
  const text = "\u{FEFF}Grüße\n";
  expect(encodeFile(new TextEncoder().encode(text))).toEqual({ encoding: TEXT, content: text });
});

it("returns what is not text as base64", () => {
  expect(encodeFile(new Uint8Array([0, 1, 2]))).toEqual({ encoding: BASE64, content: "AAEC" });
  expect(encodeFile(new Uint8Array([255, 254]))).toEqual({ encoding: BASE64, content: "//4=" });
});

it("encodes a file larger than one chunk", () => {
  const bytes = new Uint8Array(100_000);
  const { content } = encodeFile(bytes);
  expect(atob(content)).toHaveLength(bytes.length);
});
