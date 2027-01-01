/** Writes the bytes of a file as base64, the way the API takes files. */
export function writeBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}
