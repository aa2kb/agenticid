/** Private text derivatives. Only the original R2 PDF goes through Cloudflare OCR. */
export const PDF_LIMIT = 10 * 1024 * 1024;
export const MAX_PAGES = 2000;
const PART_PAGES = 100;
const PART_BYTES = 640 * 1024;
const MAX_PARTS = 64;
export type PdfRange = { first: number; last: number };
export const sectionKey = (node: string, range: PdfRange): string =>
  `pdf-text-v1/${node}/${range.first}-${range.last}.txt`;

/** Extract one page at a time. Keep the original, including images, intact and available to the bucket's native converter. */
export async function splitPdf(
  input: ArrayBuffer,
  emit: (range: PdfRange, bytes: ArrayBuffer) => Promise<void>,
): Promise<void> {
  if (input.byteLength > PDF_LIMIT) throw new Error("PDF exceeds preparation limit");
  const { getDocumentProxy } = await import("unpdf");
  const doc = await getDocumentProxy(new Uint8Array(input), {
    useWasm: false,
    verbosity: 0,
    stopAtErrors: true,
  });
  try {
    if (doc.numPages > MAX_PAGES) throw new Error("PDF exceeds page limit");
    if (doc.numPages <= PART_PAGES && input.byteLength <= PART_BYTES) return;
    let first = 1;
    let parts = 0;
    let size = 0;
    let total = 0;
    const encoder = new TextEncoder();
    let section = "";
    async function flush(last: number): Promise<void> {
      if (section) {
        if (++parts > MAX_PARTS) throw new Error("PDF exceeds section limit");
        await emit({ first, last }, encoder.encode(section).buffer);
      }
      first = last + 1;
      section = "";
      size = 0;
    }
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const text = (await page.getTextContent()).items
        .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
        .join("")
        .trim();
      page.cleanup();
      const block = text ? `[[page ${n}]]\n${text.replaceAll(/\[\[page /gi, "[page ")}\n\n` : "";
      const length = encoder.encode(block).byteLength;
      total += length;
      if (length > PART_BYTES || total > PDF_LIMIT * 2) throw new Error("PDF exceeds text limit");
      if (n - first >= PART_PAGES || size + length > PART_BYTES) await flush(n - 1);
      section += block;
      size += length;
    }
    await flush(doc.numPages);
  } finally {
    await doc.loadingTask.destroy();
  }
}
