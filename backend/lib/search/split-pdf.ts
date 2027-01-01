/** Private text derivatives. Only the original R2 PDF goes through Cloudflare OCR. */
import type { getDocumentProxy } from "unpdf";

import type { PdfRange } from "./section-key";

/** The largest PDF whose text is prepared. */
export const PDF_LIMIT = 10 * 1024 * 1024;
const MAX_PAGES = 2000;
const PART_PAGES = 100;
const PART_KIB = 640;
const PART_BYTES = PART_KIB * 1024;
const MAX_PARTS = 64;

type PdfDocument = Awaited<ReturnType<typeof getDocumentProxy>>;
type Emit = (range: PdfRange, bytes: ArrayBuffer) => Promise<void>;
/** Takes the pages one by one, and sends each part as soon as the next page no longer fits. */
type Parts = {
  append: (page: number, block: string) => Promise<void>;
  flush: (last: number) => Promise<void>;
};

function partsFor(emit: Emit): Parts {
  const encoder = new TextEncoder();
  let first = 1;
  let parts = 0;
  let size = 0;
  let total = 0;
  let section = "";
  const flush = async (last: number): Promise<void> => {
    if (section) {
      parts += 1;
      if (parts > MAX_PARTS) throw new Error("PDF exceeds section limit");
      await emit({ first, last }, encoder.encode(section).buffer);
    }
    first = last + 1;
    section = "";
    size = 0;
  };
  const append = async (page: number, block: string): Promise<void> => {
    const length = encoder.encode(block).byteLength;
    total += length;
    if (length > PART_BYTES || total > PDF_LIMIT * 2) throw new Error("PDF exceeds text limit");
    if (page - first >= PART_PAGES || size + length > PART_BYTES) await flush(page - 1);
    section += block;
    size += length;
  };
  return { append, flush };
}

/** The text of one page under its mark, or nothing for a page without text. */
async function pageBlock(doc: PdfDocument, number: number): Promise<string> {
  const page = await doc.getPage(number);
  const { items } = await page.getTextContent();
  page.cleanup();
  const text = items
    .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
    .join("")
    .trim();
  return text ? `[[page ${number}]]\n${text.replaceAll(/\[\[page /gi, "[page ")}\n\n` : "";
}

/** Extract one page at a time. Keep the original, including images, intact and available to the bucket's native converter. */
export async function splitPdf(input: ArrayBuffer, emit: Emit): Promise<void> {
  if (input.byteLength > PDF_LIMIT) throw new Error("PDF exceeds preparation limit");
  const unpdf = await import("unpdf");
  const doc = await unpdf.getDocumentProxy(new Uint8Array(input), {
    useWasm: false,
    verbosity: 0,
    stopAtErrors: true,
  });
  try {
    if (doc.numPages > MAX_PAGES) throw new Error("PDF exceeds page limit");
    if (doc.numPages <= PART_PAGES && input.byteLength <= PART_BYTES) return;
    const parts = partsFor(emit);
    for (let page = 1; page <= doc.numPages; page += 1) {
      await parts.append(page, await pageBlock(doc, page));
    }
    await parts.flush(doc.numPages);
  } finally {
    await doc.loadingTask.destroy();
  }
}
