import { parse } from "yaml";

import { isRecord } from "../is-record";

/** The settings at the top of a post, with the name of its file for error messages. */
export type FrontMatter = Readonly<{ file: string; data: Readonly<Record<string, unknown>> }>;

const FRONT_MATTER =
  /^\uFEFF?---\r?\n(?<settings>[\s\S]*?)\r?\n---[ \t]*(?:\r?\n(?<body>[\s\S]*))?$/;

/** Splits a post's file into its front matter and its Markdown. Throws when the front matter block is missing. */
export function readFrontMatter(file: string, raw: string): { front: FrontMatter; body: string } {
  const match = FRONT_MATTER.exec(raw);
  if (!match) {
    throw new Error(`${file}: the file must start with a front matter block between --- lines`);
  }
  const data: unknown = parse(match.groups?.settings ?? "");
  return {
    front: { file, data: isRecord(data) ? data : {} },
    body: (match.groups?.body ?? "").trim(),
  };
}
