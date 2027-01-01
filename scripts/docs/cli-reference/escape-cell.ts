import { escapeText } from "./escape-text";

/** Escaped text that also fits in a table cell. */
export const escapeCell = (text: string): string =>
  escapeText(text).replaceAll("|", String.raw`\|`);
