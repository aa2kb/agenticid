import { decodeBase64 } from "../decode-base64";

/** What a page cursor carries, written so that it fits in a web address. */
export const cursorText = {
  encode: (text: string): string =>
    btoa(text).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", ""),
  /** Null when the cursor was not made by `encode`. */
  decode: (cursor: string): string | null =>
    decodeBase64(cursor.replaceAll("-", "+").replaceAll("_", "/")),
};
