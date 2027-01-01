/** Deterministic PDF with native text. Same byte layout as the 901-page connected-source pilot. */
export function volume(control = false): Uint8Array<ArrayBuffer> {
  const filler = Array.from(
    { length: 900 },
    (_, i) =>
      `BT /F1 8 Tf 40 760 Td 10 TL ${Array.from(
        { length: 70 },
        (_, j) =>
          `(Test filler page ${i} line ${j}: routine placeholder text with nothing of interest.) Tj T* `,
      ).join("")}ET`,
  );
  const line = (s: string): string => `BT /F1 8 Tf 40 760 Td 10 TL (${s}) Tj T* ET`;
  const pages = control
    ? [
        ...filler.slice(500, 750),
        line(
          "Test cobalt: The orchard caretaker wears purple gloves for the autumn harvest. Reference word: zephyrquartz.",
        ),
        ...filler.slice(750),
      ]
    : [
        ...filler,
        line(
          "The harbour crane operator wears a yellow helmet on Fridays. Reference word: petrichor.",
        ),
      ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  function add(value: string): void {
    offsets.push(body.length);
    body += `${offsets.length} 0 obj\n${value}\nendobj\n`;
  }
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${i * 2 + 5} 0 R`).join(" ")}] /Count ${
      pages.length
    } >>`,
  );
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  pages.forEach((p, i) => {
    add(`<< /Length ${p.length} >>\nstream\n${p}\nendstream`);
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${
        i * 2 + 4
      } 0 R >>`,
    );
  });
  const start = body.length;
  body += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets
    .map((n) => `${String(n).padStart(10, "0")} 00000 n \n`)
    .join("")}trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return new TextEncoder().encode(body);
}
