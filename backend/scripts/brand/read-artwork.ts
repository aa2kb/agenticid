import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/** The approved logo: all of it, and its two parts. */
export type Artwork = {
  readonly all: string;
  readonly emblem: string;
  readonly wordmark: string;
};

const allowedTags: ReadonlySet<string> = new Set([
  "svg",
  "defs",
  "g",
  "path",
  "circle",
  "linearGradient",
  "stop",
]);

/** Stops when the logo is not the approved drawing, or holds anything but plain shapes. */
function checkMaster(master: string): void {
  assert.match(master, /viewBox="262 282 500 460"/);
  assert.doesNotMatch(master, /<!|<\?|href|data:|\bon\w+\s*=|url\((?!#)/i);
  for (const [, tag = ""] of master.matchAll(/<\/?([\w:-]+)/g)) {
    assert.ok(allowedTags.has(tag), `Unexpected <${tag}> in the logo`);
  }
}

/** Reads the approved logo, which every other brand file is made from. */
export function readArtwork(path: string): Artwork {
  const master = readFileSync(path, "utf8");
  checkMaster(master);
  const all = master.slice(master.indexOf(">") + 1, master.lastIndexOf("</svg>")).trim();
  const boundary = all.indexOf('<g id="wordmark-agent"');
  assert.ok(boundary > 0 && all.includes('id="wordmark-id"'), "The logo has no wordmark");
  return { all, emblem: all.slice(0, boundary).trim(), wordmark: all.slice(boundary) };
}
