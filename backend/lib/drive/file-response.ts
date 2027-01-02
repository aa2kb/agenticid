/**
 * A file as an HTTP response. Drive files come from agents, so they are served with a type decided by the server from
 * the extension, never sniffed, never cached by anyone else and with no scripts (CSP). Only PNG, JPEG, audio and
 * plain-text types are shown inline; everything else downloads.
 */
import { OPAQUE } from "./content-type-for";
import type { Delivery } from "./read-file";

const PROTECTED = {
  "accept-ranges": "bytes",
  "x-content-type-options": "nosniff",
  "cache-control": "private, no-store",
  "content-security-policy": "default-src 'none'; sandbox",
  "cross-origin-resource-policy": "same-origin",
};

const withCharset = (type: string): string =>
  type.startsWith("text/") ? `${type}; charset=utf-8` : type;

/** The file's name as a header: plain ASCII for old clients, and the real name for the others. */
function disposition({ inline, node: { name } }: Delivery): string {
  const ascii = name.replaceAll(/[^A-Za-z0-9._ -]/g, "_") || "download";
  const kind = inline ? "inline" : "attachment";
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** The whole file (200) or the part of it that was asked for (206). */
export function fileResponse(file: Delivery): Response {
  const { body, range, size } = file.object;
  const headers = new Headers({
    ...PROTECTED,
    "content-type": file.inline ? withCharset(file.contentType) : OPAQUE,
    "content-length": String(range ? range.end - range.start + 1 : size),
    "content-disposition": disposition(file),
  });
  if (range) headers.set("content-range", `bytes ${range.start}-${range.end}/${size}`);
  return new Response(body, { status: range ? 206 : 200, headers });
}
