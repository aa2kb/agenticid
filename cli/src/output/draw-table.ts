type Row = readonly string[];

/** Draws rows in columns under a header. */
export function drawTable(rows: readonly Row[], header: Row): string {
  const all = [header, ...rows];
  const widths = header.map((_, i) => Math.max(...all.map((row) => (row[i] ?? "").length)));
  const lines = all.map((row) => {
    const cells = row.map((cell, i) => (i === row.length - 1 ? cell : cell.padEnd(widths[i] ?? 0)));
    return cells.join("  ").trimEnd();
  });
  return `${lines.join("\n")}\n`;
}
