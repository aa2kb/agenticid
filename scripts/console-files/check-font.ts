import assert from "node:assert/strict";

import fonts from "./fonts.json" with { type: "json" };
import { hashFile } from "./hash-file.ts";

const families: Readonly<Record<string, string>> = fonts;
const signatureLength = 4;

/** Accepts only the open fonts on the list, each under its own name. */
export function checkFont(name: string, bytes: Buffer): void {
  const signature = name.endsWith(".woff2") ? "wOF2" : "wOFF";
  assert.equal(bytes.subarray(0, signatureLength).toString(), signature);
  const family = families[hashFile(bytes)];
  assert.ok(
    family !== undefined && name.startsWith(`assets/${family}-`),
    "Unapproved standalone font",
  );
}
