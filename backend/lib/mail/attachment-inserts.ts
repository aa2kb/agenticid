import { attachments } from "@schema";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

import type { StoredMailFile } from "./mail-file";

/** One statement for each file of a message. */
export const attachmentInserts = (
  files: readonly StoredMailFile[],
  owner: { workspaceId: string; messageId: string },
): SQLWrapper[] =>
  files.map(({ id, filename, contentType, content, key }) =>
    db.insert(attachments).values({
      ...owner,
      id,
      filename,
      contentType,
      sizeBytes: content.byteLength,
      r2Key: key,
    }),
  );
