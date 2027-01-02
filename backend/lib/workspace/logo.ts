import { decodeBase64 } from "@/server/decode-base64";

import { ApiProblemError } from "../api/problem";
import { isStaticSvg } from "./is-static-svg";

const MAX_BYTES = 524_288;
/** The longest data URL a logo under 512 KiB can have. */
export const MAX_LOGO_TEXT = 699_100;

/** A checked logo image. */
export type Logo = { type: string; bytes: Uint8Array<ArrayBuffer> };

const invalid = (): ApiProblemError =>
  new ApiProblemError(400, "invalid_logo", "Use a static SVG, PNG or WebP image under 512 KiB");

/** Where a PNG names its last chunk, before the four bytes of its checksum. */
const PNG_END = { start: -8, end: -4 };

const isPng = (binary: string): boolean =>
  binary.startsWith("\u0089PNG\r\n\u001A\n") &&
  binary.startsWith("IHDR", 12) &&
  binary.slice(PNG_END.start, PNG_END.end) === "IEND";

/** A WebP file names its own length, without the 8 bytes before it. */
function isWebp(binary: string, bytes: Uint8Array<ArrayBuffer>): boolean {
  const named = binary.startsWith("RIFF") && binary.startsWith("WEBPVP8", 8);
  return named && new DataView(bytes.buffer).getUint32(4, true) === bytes.length - 8;
}

/** Whether the bytes are the image their type claims. */
function matchesType(type: string, binary: string, bytes: Uint8Array<ArrayBuffer>): boolean {
  if (type === "image/png") return isPng(binary);
  return type === "image/webp" ? isWebp(binary, bytes) : isStaticSvg(bytes);
}

/** Reads a logo from its base64 data URL, or refuses anything but a small static image. */
export function logoBytes(data: string): Logo {
  if (data.length > MAX_LOGO_TEXT) throw invalid();
  const match = /^data:(image\/(?:png|webp|svg\+xml));base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  const [, type = "", encoded = ""] = match ?? [];
  const binary = decodeBase64(encoded);
  if (!binary || binary.length >= MAX_BYTES) throw invalid();
  const bytes = Uint8Array.from(binary, (char) => char.codePointAt(0) ?? 0);
  if (!matchesType(type, binary, bytes)) throw invalid();
  return { type, bytes };
}
