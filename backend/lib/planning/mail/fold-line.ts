/** The iCalendar format allows 75 bytes a line; the lines after the first start with a space, which counts. */
const LINE_BYTES = 75;

const byteLength = (text: string): number => new TextEncoder().encode(text).length;

/** Folds a content line of an .ics file, never inside a character. */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const char of line) {
    const size = byteLength(char);
    if (bytes + size > LINE_BYTES) {
      parts.push(current);
      current = " ";
      bytes = 1;
    }
    current += char;
    bytes += size;
  }
  return [...parts, current].join("\r\n");
}
