/**
 * Mail files as downloads. Mail comes from strangers, so every file is served as an opaque attachment:
 * never a type the browser would render, never sniffed, never cached by anyone else.
 */
import { storage } from "void/storage";

import { findAttachment, findMessage } from "./queries";

export async function downloadResponse(
  key: string,
  filename: string,
  contentType = "application/octet-stream",
): Promise<Response | null> {
  const object = await storage.get(key);
  if (!object) return null;
  const ascii = filename.replaceAll(/[^A-Za-z0-9._ -]/g, "_") || "download";
  return new Response(object.body, {
    headers: {
      "content-type": contentType,
      "content-disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename || ascii)}`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}

export async function rawMessageDownload(
  workspaceId: string,
  messageId: string,
): Promise<Response | null> {
  const row = await findMessage(workspaceId, messageId);
  return row?.direction === "in"
    ? downloadResponse(row.rawKey, `${row.id}.eml`, "message/rfc822")
    : null;
}

export async function attachmentDownload(
  workspaceId: string,
  messageId: string,
  attachmentId: string,
): Promise<Response | null> {
  const file = await findAttachment(workspaceId, messageId, attachmentId);
  return file ? downloadResponse(file.r2Key, file.filename) : null;
}
