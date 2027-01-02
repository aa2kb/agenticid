import { expect, it } from "vitest";

import { decodeFiles } from "./decode-files";
import { MAX_ATTACHMENT_BYTES } from "./limits";

it("decodes wrapped base64, and gives a file without a type the opaque one", () => {
  expect(
    decodeFiles([
      { filename: "a.txt", contentType: " text/plain ", content: "aGVs\r\nbG8=" },
      { filename: "b", contentType: " ", content: "/w==" },
    ]),
  ).toEqual([
    { filename: "a.txt", contentType: "text/plain", content: new TextEncoder().encode("hello") },
    { filename: "b", contentType: "application/octet-stream", content: new Uint8Array([255]) },
  ]);
});

it("refuses a file that is not base64, by its name", () => {
  expect(() => decodeFiles([{ filename: "a.txt", content: "%%%" }])).toThrow(
    expect.objectContaining({
      status: 400,
      code: "invalid_request",
      message: "attachments: a.txt is not valid base64",
    }),
  );
});

it("refuses files that are too large together, though each would fit", () => {
  const half = btoa("a".repeat(MAX_ATTACHMENT_BYTES / 2 + 1));
  const file = { filename: "half.bin", content: half };
  expect(decodeFiles([file])).toHaveLength(1);
  expect(() => decodeFiles([file, file])).toThrow(
    expect.objectContaining({ status: 400, message: "attachments: at most 10 MiB in all" }),
  );
});
