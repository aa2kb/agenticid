/** Puts a text on one line and cuts it at a length. */
export function clipText(text: string, length: number): string {
  const line = text.replaceAll(/\s+/gu, " ").trim();
  return line.length > length ? `${line.slice(0, length - 1)}…` : line;
}
