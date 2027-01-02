/** One line of a workflow file. Line numbers start at 1. */
type Line = { text: string; number: number };

/** A key directly under a job, such as `runs-on`. */
export type Property = { value: string; line: number };

/** One job of a workflow, with the keys directly under it. */
export type Job = { name: string; line: number; properties: ReadonlyMap<string, Property> };

const indentOf = ({ text }: Line): number => text.length - text.trimStart().length;
const isBlank = ({ text }: Line): boolean => text.trim() === "" || text.trim().startsWith("#");

/** The lines under `jobs:` up to the next top-level key, without blank lines and comments. */
function listJobLines(text: string): readonly Line[] {
  const lines = text.split(/\r?\n/u).map((line, i) => ({ text: line, number: i + 1 }));
  const start = lines.findIndex((line) => /^jobs:\s*(#.*)?$/u.test(line.text));
  if (start === -1) return [];
  const filled = lines.slice(start + 1).filter((line) => !isBlank(line));
  const end = filled.findIndex((line) => indentOf(line) === 0);
  return end === -1 ? filled : filled.slice(0, end);
}

function readProperties(lines: readonly Line[]): ReadonlyMap<string, Property> {
  const indent = Math.min(...lines.map((line) => indentOf(line)));
  const properties = new Map<string, Property>();
  for (const line of lines.filter((candidate) => indentOf(candidate) === indent)) {
    const match = /^([\w-]+):\s*(.*)$/u.exec(line.text.trim());
    if (match) {
      const [, key = "", rest = ""] = match;
      properties.set(key, { value: rest.replace(/(^|\s)#.*$/u, "").trim(), line: line.number });
    }
  }
  return properties;
}

function readName({ text }: Line): string {
  return text
    .trim()
    .replace(/:.*$/u, "")
    .replaceAll(/^["']|["']$/gu, "");
}

/** Reads the jobs of one workflow file's text, as far as the workflow check needs them. */
export function readJobs(text: string): readonly Job[] {
  const lines = listJobLines(text);
  const [first] = lines;
  if (!first) return [];
  const starts = lines.flatMap((line, i) => (indentOf(line) === indentOf(first) ? [i] : []));
  return starts.flatMap((start, i) => {
    const header = lines[start];
    if (!header) return [];
    const properties = readProperties(lines.slice(start + 1, starts[i + 1]));
    return [{ name: readName(header), line: header.number, properties }];
  });
}
