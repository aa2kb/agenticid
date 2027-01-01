/** Says how to read the next page of a list, when there is one. */
export function describeNextPage({ next }: { next?: string | null }): string {
  return next === undefined || next === null || next === "" ? "" : `More: --cursor ${next}\n`;
}
