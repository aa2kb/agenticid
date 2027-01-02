import { isClerkAPIResponseError } from "@clerk/backend/errors";

/** Clerk's own answer that it has no such record. Another 404, such as one from a proxy, does not count. */
const isMissing = (error: unknown): boolean =>
  isClerkAPIResponseError(error) &&
  error.status === 404 &&
  error.errors.some(({ code }) => code === "resource_not_found");

/** Reads one record by its id. Answers null only when Clerk confirms that it does not exist. */
export async function findInClerk<Item extends { id: string }>(
  id: string,
  request: () => Promise<Item>,
): Promise<Item | null> {
  try {
    const item = await request();
    if (item.id !== id) throw new Error("Mismatched Clerk identity");
    return item;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}
