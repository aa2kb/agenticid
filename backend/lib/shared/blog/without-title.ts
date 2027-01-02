/** A post's text without a first "# Title" line: the page already shows the title as its one H1. */
export function withoutTitle(body: string, title: string): string {
  const first = /^#\s+(?<heading>.+)\r?\n/.exec(`${body}\n`);
  if (first?.groups?.heading?.trim() !== title) return body;
  return body.slice(first[0].length).trim();
}
