import { storage } from "void/storage";

import { logFailure } from "../log-failure";

type MailObject = { key: string; content: ArrayBuffer | Uint8Array; contentType: string };
type Options = {
  /** Writes the rows that refer to the objects. */
  commit: () => Promise<void>;
  /** Tells whether a commit that failed was saved after all. Without it, a failure always counts as not saved. */
  isCommitted?: () => Promise<boolean>;
  /** Called once the objects are removed, or could not be, to answer with an error of its own. */
  onRemoved?: (error: unknown) => never;
};

/**
 * Writes the objects of one mail, then its rows. When either fails, the objects written so far are removed and the error is
 * thrown again. When `isCommitted` cannot answer, the objects are left alone, because rows may refer to them.
 */
export async function storeObjects(
  objects: readonly MailObject[],
  { commit, isCommitted, onRemoved }: Options,
): Promise<void> {
  const written: string[] = [];
  try {
    for (const { key, content, contentType } of objects) {
      await storage.put(key, content, { httpMetadata: { contentType } });
      written.push(key);
    }
    await commit();
  } catch (error) {
    if (await isCommitted?.()) return;
    if (written.length > 0) {
      await storage.delete(written).catch(logFailure("mail objects could not be removed", "error"));
    }
    onRemoved?.(error);
    throw error;
  }
}
