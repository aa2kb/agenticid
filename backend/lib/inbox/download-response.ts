import { storage } from "void/storage";

/**
 * A mail file as a download, or null when it is not stored. Mail comes from strangers, so every file is served as an opaque
 * attachment: never a type the browser would render, never sniffed, never cached by anyone else.
 */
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
