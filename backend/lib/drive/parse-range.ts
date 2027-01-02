import type { ObjectRange } from "./bucket-store";

type ByteRange = NonNullable<ObjectRange>;

const lastBytes = (tail: number, size: number): ByteRange => ({
  start: Math.max(size - tail, 0),
  end: size - 1,
});

const rangeFrom = (start: number, last: string | undefined, size: number): ByteRange => ({
  start,
  end: last ? Math.min(Number(last), size - 1) : size - 1,
});

/** `bytes=a-b`, `bytes=a-` or `bytes=-n` against a known size; null when absent or not satisfiable as a single range. */
export function parseRange(
  header: string | null | undefined,
  size: number,
): ObjectRange | "invalid" {
  const text = header?.trim();
  if (!text?.startsWith("bytes=")) return null;
  const match = /^bytes=(?:(\d+)-(\d*)|-(\d+))$/.exec(text);
  if (!match) return "invalid";
  const [, first, last, tail] = match;
  const range = first ? rangeFrom(Number(first), last, size) : lastBytes(Number(tail), size);
  return range.start >= size || range.start > range.end ? "invalid" : range;
}
