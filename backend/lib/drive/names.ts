/**
 * Names and types of Drive: the physical bucket name derived from the two immutable ids, file and folder name rules,
 * and the content type a file is served with (decided from its extension, never from what the uploader declared).
 */

const ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";

/** RFC 4648 Base32, lower case, no padding: 16 bytes become 26 characters. */
export function base32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function unbase32(text: string): Uint8Array {
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of text) {
    const index = ALPHABET.indexOf(char);
    if (index === -1) throw new Error("Not a Base32 string");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Uint8Array.from(bytes);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function uuidBytes(uuid: string): Uint8Array {
  if (!UUID.test(uuid)) throw new Error("Not a lower-case UUID");
  const hex = uuid.replaceAll("-", "");
  return Uint8Array.from({ length: 16 }, (_, i) =>
    Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16),
  );
}

export function bytesUuid(bytes: Uint8Array): string {
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The logical key of a bucket: the two ids joined with an underscore. Internal; never shown. */
export const logicalKey = (teamUuid: string, bucketUuid: string) => `${teamUuid}_${bucketUuid}`;

/**
 * The R2 bucket name for a logical key: each UUID as 26 lower-case Base32 characters, joined with a hyphen (53
 * characters; R2 allows 3 to 63 of a-z, 0-9 and "-", and no underscores). Lossless: both UUIDs can be read back.
 */
export function physicalBucketName(teamUuid: string, bucketUuid: string): string {
  return `${base32(uuidBytes(teamUuid))}-${base32(uuidBytes(bucketUuid))}`;
}

export function idsFromPhysicalName(name: string): { teamUuid: string; bucketUuid: string } {
  const [team, bucket, ...rest] = name.split("-");
  if (!team || !bucket || rest.length > 0) throw new Error("Not a Drive bucket name");
  return { teamUuid: bytesUuid(unbase32(team)), bucketUuid: bytesUuid(unbase32(bucket)) };
}

export const NAME_MAX = 255;
export const DRIVE_NAME_MAX = 80;

/** A file or folder name, or why it is not allowed. */
export function cleanName(
  raw: string,
  max = NAME_MAX,
): { ok: true; name: string; key: string } | { ok: false; message: string } {
  const name = raw.normalize("NFC").trim();
  if (!name) return { ok: false, message: "Give it a name" };
  if (name.length > max) return { ok: false, message: `Names can have up to ${max} characters` };
  // oxlint-disable-next-line no-control-regex -- refusing control characters is the purpose of this check
  if (/[\u0000-\u001F\u007F/\\]/u.test(name)) {
    return { ok: false, message: "A name cannot contain slashes or control characters" };
  }
  if (name === "." || name === "..") return { ok: false, message: "That name is not allowed" };
  return { ok: true, name, key: name.toLowerCase() };
}

/** Types a file is shown inline with. Everything else is a download. */
const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
  weba: "audio/webm",
  md: "text/markdown",
  markdown: "text/markdown",
  txt: "text/plain",
  log: "text/plain",
  csv: "text/csv",
  json: "application/json",
  pdf: "application/pdf",
  zip: "application/zip",
};

export const OPAQUE = "application/octet-stream";

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export const contentTypeFor = (name: string): string => TYPES[extensionOf(name)] ?? OPAQUE;

/** Previews the browser may render in the console: PNG, JPEG, audio and plain-text types. */
export function previewKind(contentType: string): "image" | "audio" | "markdown" | "text" | null {
  if (contentType === "image/png" || contentType === "image/jpeg") return "image";
  if (contentType.startsWith("audio/")) return "audio";
  if (contentType === "text/markdown") return "markdown";
  if (contentType === "text/plain" || contentType === "text/csv") return "text";
  return null;
}

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_DEPTH = 24;
