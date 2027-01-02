import { expect, it } from "vitest";

import { createTerminal } from "../tests/support/create-terminal";
import { readIfPresent } from "./read-if-present";

it("reads a file and answers null when there is none", async () => {
  const { io } = createTerminal({ files: { "/cfg/a": "text" } });
  await expect(readIfPresent(io, "/cfg/a")).resolves.toBe("text");
  await expect(readIfPresent(io, "/cfg/b")).resolves.toBeNull();
});

it("stops when the file is there but cannot be read", async () => {
  const closed = Object.assign(new Error("permission denied"), { code: "EACCES" });
  const io = { ...createTerminal().io, readFile: () => Promise.reject(closed) };
  await expect(readIfPresent(io, "/cfg/a")).rejects.toMatchObject({
    code: "usage",
    message: "Cannot read /cfg/a",
  });
});
