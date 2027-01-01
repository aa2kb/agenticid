/** The bytes of a base64 text, one character each, or null when it is not base64. */
export function decodeBase64(text: string): string | null {
  try {
    return atob(text);
  } catch (error) {
    if (error instanceof DOMException) return null;
    throw error;
  }
}
