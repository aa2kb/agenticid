import { downloadResponse } from "./download-response";
import { findMessage } from "./find-message";

/** A received message as the mail file it came in, or null for sent mail and for a message the workspace does not have. */
export async function rawMessageDownload(
  workspaceId: string,
  messageId: string,
): Promise<Response | null> {
  const row = await findMessage(workspaceId, messageId);
  return row?.direction === "in"
    ? downloadResponse(row.rawKey, `${row.id}.eml`, "message/rfc822")
    : null;
}
