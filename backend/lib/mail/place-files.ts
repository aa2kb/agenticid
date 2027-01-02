import { newId } from "../ids";
import type { MailFileContent, StoredMailFile } from "./mail-file";

/** Gives each file of a message an id and its place in the file storage. */
export const placeFiles = (
  files: readonly MailFileContent[],
  { prefix, messageId }: { prefix: string; messageId: string },
): StoredMailFile[] =>
  files.map((file) => {
    const id = newId("att");
    return { ...file, id, key: `${prefix}/att/${messageId}/${id}` };
  });
