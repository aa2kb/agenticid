const WIDTH = 8;

/** One line of a card: its label and its value. A line without a value is left out. */
export type Field = readonly [label: string, value: string | number | null | undefined];

/** Draws labelled values, one per line. */
export function drawFields(fields: readonly Field[], width = WIDTH): string {
  const lines = fields.map(([label, value]) =>
    value === undefined || value === null ? "" : `${label.padEnd(width)} ${value}\n`,
  );
  return lines.join("");
}
