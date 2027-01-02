import { expect, it } from "vitest";

import { hashKey } from "./hash-key";

it("is the SHA-256 in hexadecimal, as the stored hashes are", async () => {
  await expect(hashKey("abc")).resolves.toBe(
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
});
