import { decodeUtf8 } from "../decode-utf8";
import { encodeBase64 } from "../encode-base64";
import { FILE_ENCODINGS } from "./schemas";

const [TEXT, BASE64] = FILE_ENCODINGS;

export type EncodedFile = { encoding: (typeof FILE_ENCODINGS)[number]; content: string };

/** A file's content for a JSON answer: as it is when it is text, otherwise as base64. */
export function encodeFile(bytes: Uint8Array): EncodedFile {
  const text = bytes.includes(0) ? null : decodeUtf8(bytes, { keepMark: true });
  return text === null
    ? { encoding: BASE64, content: encodeBase64(bytes) }
    : { encoding: TEXT, content: text };
}
