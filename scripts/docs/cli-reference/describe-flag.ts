import type { Flag } from "../../../cli/src/types";
import { escapeCell } from "./escape-cell";

const values: Readonly<Record<Flag["type"], string>> = {
  boolean: "",
  list: " <a,b>",
  number: " <n>",
  repeat: " <text>…",
  string: " <text>",
};

/** One row of a flag table. */
export function describeFlag({ description, name, short = "", type }: Flag): string {
  const shortForm = short === "" ? "" : `-${short}, `;
  return `| \`${shortForm}--${name}${values[type]}\` | ${type} | ${escapeCell(description)} |`;
}
