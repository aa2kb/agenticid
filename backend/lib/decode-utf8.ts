/** The text of a file's bytes, or null when they are not UTF-8 text. */
export function decodeUtf8(bytes: Uint8Array, options: { keepMark: boolean }): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: options.keepMark }).decode(bytes);
  } catch (error) {
    if (error instanceof TypeError) return null;
    throw error;
  }
}
