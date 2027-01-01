export type PageQuery = { cursor?: string | undefined; limit?: number | undefined };

/** Anything else in front means the first page. */
const LEADING_NUMBER = /^\s*\+?(\d+)/;

/** A page of a list: the cursor is the number of items already seen. */
export function pageOf<T>(
  items: T[],
  { cursor, limit }: PageQuery,
  fallback = 20,
): { items: T[]; next: string | null } {
  const start = Number(LEADING_NUMBER.exec(cursor ?? "")?.[1] ?? 0);
  const end = start + (limit ?? fallback);
  return { items: items.slice(start, end), next: end < items.length ? String(end) : null };
}
