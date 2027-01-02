const FILLER_PAGES = 900;
const LINES_PER_PAGE = 70;
/** Where the control volume puts its passage among the filler pages. */
const CONTROL = { from: 500, passage: 750 };
/** Catalog, page tree and font come before the first page's two objects. */
const FIRST_PAGE_OBJECT = 4;

const textPage = (shown: string): string => `BT /F1 8 Tf 40 760 Td 10 TL ${shown}ET`;

const linePage = (line: string): string => textPage(`(${line}) Tj T* `);

function fillerPage(page: number): string {
  const lines = Array.from(
    { length: LINES_PER_PAGE },
    (_, line) =>
      `(Test filler page ${page} line ${line}: routine placeholder text with nothing of interest.) Tj T* `,
  );
  return textPage(lines.join(""));
}

function volumePages(control: boolean): string[] {
  const filler = Array.from({ length: FILLER_PAGES }, (_, page) => fillerPage(page));
  if (!control) {
    return [
      ...filler,
      linePage(
        "The harbour crane operator wears a yellow helmet on Fridays. Reference word: petrichor.",
      ),
    ];
  }
  return [
    ...filler.slice(CONTROL.from, CONTROL.passage),
    linePage(
      "Test cobalt: The orchard caretaker wears purple gloves for the autumn harvest. Reference word: zephyrquartz.",
    ),
    ...filler.slice(CONTROL.passage),
  ];
}

/** Each page is two objects, its content and then the page itself. */
function pdfObjects(pages: readonly string[]): string[] {
  const contentOf = (page: number): number => page * 2 + FIRST_PAGE_OBJECT;
  const kids = pages.map((_, page) => `${contentOf(page) + 1} 0 R`).join(" ");
  return [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...pages.flatMap((content, page) => [
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentOf(page)} 0 R >>`,
    ]),
  ];
}

/** Deterministic PDF with native text. Same byte layout as the 901-page connected-source pilot. */
export function volume(control = false): Uint8Array<ArrayBuffer> {
  let body = "%PDF-1.4\n";
  const entries: string[] = [];
  for (const object of pdfObjects(volumePages(control))) {
    entries.push(`${String(body.length).padStart(10, "0")} 00000 n \n`);
    body += `${entries.length} 0 obj\n${object}\nendobj\n`;
  }
  const size = entries.length + 1;
  const table = `xref\n0 ${size}\n0000000000 65535 f \n${entries.join("")}`;
  const trailer = `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${body.length}\n%%EOF\n`;
  return new TextEncoder().encode(body + table + trailer);
}
