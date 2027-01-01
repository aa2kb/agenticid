import { invalidField } from "../invalid-field";

type LineRule = { field: string; max: number; empty: string };

/** A name or title on one line, with single spaces; 400 when it is empty, too long or holds control characters. */
export function cleanLine(raw: string, { field, max, empty }: LineRule): string {
  const line = raw.trim().replaceAll(/\s+/g, " ");
  if (!line) throw invalidField(field, empty);
  if (line.length > max) throw invalidField(field, `At most ${max} characters`);
  if (/\p{Cc}/u.test(line)) throw invalidField(field, "No control characters");
  return line;
}
