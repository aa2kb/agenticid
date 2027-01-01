/** The pages of a PDF that one text part holds, both included. */
export type PdfRange = { first: number; last: number };

/** Where the text of a page range is kept in the drive's bucket. */
export const sectionKey = (node: string, range: PdfRange): string =>
  `pdf-text-v1/${node}/${range.first}-${range.last}.txt`;
