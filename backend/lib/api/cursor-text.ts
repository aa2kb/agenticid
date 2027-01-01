import { decodeBase64 } from "../decode-base64";
import { decodeUtf8 } from "../decode-utf8";

/** What a page cursor carries, written so that it fits in a web address. */
export const cursorText = {
  encode: (text: string): string =>
    btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCodePoint(byte)).join(""))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", ""),
  /** Null when the cursor was not made by `encode`. */
  decode(cursor: string): string | null {
    const binary = decodeBase64(cursor.replaceAll("-", "+").replaceAll("_", "/"));
    if (binary === null) return null;
    const bytes = Uint8Array.from(binary, (byte) => byte.codePointAt(0) ?? 0);
    return decodeUtf8(bytes, { keepMark: true });
  },
};
