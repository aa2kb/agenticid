/** `String.fromCodePoint` takes each byte as an argument, and a call can only have so many. */
const CHUNK = 0x80_00;

/** Bytes of any length as a base64 text. */
export function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let at = 0; at < bytes.length; at += CHUNK) {
    binary += String.fromCodePoint(...bytes.subarray(at, at + CHUNK));
  }
  return btoa(binary);
}
