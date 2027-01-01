/** Removes the markers AI Search adds around a chunk of a D1 row (`# title` and `- **key:** value` lines). */
export function plainText(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^\s*#\s/.test(line) && !/^\s*-\s+\*\*[^*]+:\*\*/.test(line))
    .join(" ")
    .replaceAll(/\s+/g, " ")
    .trim();
}
