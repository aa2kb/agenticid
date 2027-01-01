import { decodeUtf8 } from "../decode-utf8";
import { FILE_ENCODINGS } from "./schemas";

const [TEXT, BASE64] = FILE_ENCODINGS;
/** `String.fromCodePoint` takes each byte as an argument, and a call can only have so many. */
const CHUNK = 0x80_00;

export type EncodedFile = { encoding: (typeof FILE_ENCODINGS)[number]; content: string };

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let at = 0; at < bytes.length; at += CHUNK) {
    binary += String.fromCodePoint(...bytes.subarray(at, at + CHUNK));
  }
  return btoa(binary);
}

/** A file's content for a JSON answer: as it is when it is text, otherwise as base64. */
export function encodeFile(bytes: Uint8Array): EncodedFile {
  const text = bytes.includes(0) ? null : decodeUtf8(bytes, { keepMark: true });
  return text === null
    ? { encoding: BASE64, content: base64(bytes) }
    : { encoding: TEXT, content: text };
}
