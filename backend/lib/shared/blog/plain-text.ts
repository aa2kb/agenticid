/** Stands on both sides of a code span's number while the rest of the text is cleaned. */
const MARK = "\u0000";

/** Markdown as plain text. Code spans keep their text exactly (`version_conflict` stays `version_conflict`), and an underscore inside a word is not emphasis. */
export function plainText(markdown: string): string {
  const code: string[] = [];
  const cleaned = markdown
    .replaceAll(MARK, "")
    .replaceAll(
      /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g,
      (_, _ticks: string, text: string) => `${MARK}${code.push(text.trim()) - 1}${MARK}`,
    )
    .replaceAll(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replaceAll(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replaceAll("*", "")
    .replaceAll(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "")
    .replaceAll(/\s+/g, " ")
    .trim();
  // Every second piece is the number of a code span.
  return cleaned
    .split(MARK)
    .map((piece, index) => (index % 2 === 0 ? piece : (code[Number(piece)] ?? "")))
    .join("");
}
