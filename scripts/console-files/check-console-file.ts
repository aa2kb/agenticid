import assert from "node:assert/strict";

import { checkFont } from "./check-font.ts";
import { checkText } from "./check-text.ts";

const allowedName =
  /^(index\.html|config\.json|licenses\.txt|assets\/[\w.-]+-[\w-]{8}\.(js|css|woff2?))$/;

/** Throws unless the file may ship in the public copy of the compiled console. */
export function checkConsoleFile(name: string, bytes: Buffer): void {
  assert.match(name, allowedName);
  assert.ok(bytes.length > 0 && !/\.map(?:\.|$)/i.test(name), "Forbidden map or empty file");
  if (/\.woff2?$/.test(name)) checkFont(name, bytes);
  checkText(name, bytes.toString());
}
