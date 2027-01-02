/** How many records Clerk returns per page. */
export const PAGE_SIZE = 100;

type Page<Item> = { data: Item[]; totalCount: number };

/** Reads a listing to its end. A page that is short, repeats a record or changes the total stops it: nothing is missed unseen. */
export async function completeListing<Item extends { id: string }>(
  readPage: (offset: number) => Promise<Page<Item>>,
): Promise<Map<string, Item>> {
  const found = new Map<string, Item>();
  let expected: number | undefined;
  do {
    const { data, totalCount } = await readPage(found.size);
    expected ??= totalCount;
    if (
      !Number.isSafeInteger(totalCount) ||
      expected !== totalCount ||
      data.length !== Math.min(PAGE_SIZE, totalCount - found.size)
    ) {
      throw new Error("Incomplete directory");
    }
    for (const row of data) {
      if (!row.id || found.has(row.id)) throw new Error("Duplicate directory page");
      found.set(row.id, row);
    }
  } while (found.size < expected);
  return found;
}
