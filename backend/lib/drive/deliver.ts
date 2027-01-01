/**
 * A file as an HTTP response. Drive files come from agents, so they are served with a type decided by the server from
 * the extension, never sniffed, never cached by anyone else and with no scripts (CSP). Only PNG, JPEG, audio and
 * plain-text types are shown inline; everything else downloads.
 */
import type { Delivery } from "./nodes";

const withCharset = (type: string) => (type.startsWith("text/") ? `${type}; charset=utf-8` : type);

export function fileResponse(file: Delivery): Response {
  const { node, object } = file;
  const ascii = node.name.replaceAll(/[^A-Za-z0-9._ -]/g, "_") || "download";
  const length = object.range ? object.range.end - object.range.start + 1 : object.size;
  const headers: Record<string, string> = {
    "content-type": file.inline ? withCharset(file.contentType) : "application/octet-stream",
    "content-length": String(length),
    "accept-ranges": "bytes",
    "content-disposition": `${file.inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(node.name)}`,
    "x-content-type-options": "nosniff",
    "cache-control": "private, no-store",
    "content-security-policy": "default-src 'none'; sandbox",
    "cross-origin-resource-policy": "same-origin",
  };
  if (object.range) {
    headers["content-range"] = `bytes ${object.range.start}-${object.range.end}/${object.size}`;
  }
  return new Response(object.body, { status: object.range ? 206 : 200, headers });
}

export const unsatisfiable = (size: number): Response =>
  new Response(null, {
    status: 416,
    headers: { "content-range": `bytes */${size}`, "cache-control": "private, no-store" },
  });
