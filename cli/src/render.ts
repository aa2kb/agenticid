/** Output: JSON for scripts and pipes, plain tables and lines for people. */
export const pretty = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

export function table(rows: string[][], header: string[]): string {
  const all = [header, ...rows];
  const widths = header.map((_, i) => Math.max(...all.map((r) => (r[i] ?? "").length)));
  const line = (r: string[]) =>
    r
      .map((cell, i) => (i === r.length - 1 ? cell : cell.padEnd(widths[i]!)))
      .join("  ")
      .trimEnd();
  return `${all.map(line).join("\n")}\n`;
}

export const clip = (text: string, max: number) => {
  const one = text.replaceAll(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
};

export const when = (iso: string) => iso.replace("T", " ").replace(/:\d\d(\.\d+)?Z$/, "Z");

type Person = { address: string; name: string };
export const person = (p: Person | undefined) =>
  p ? (p.name ? `${p.name} <${p.address}>` : p.address) : "";
export const people = (list: Person[]) => list.map(person).join(", ");
