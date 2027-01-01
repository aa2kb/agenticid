/** A part of a web address with its `%…` codes read, or null when a code is not valid. */
export function decodeUri(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch (error) {
    if (error instanceof URIError) return null;
    throw error;
  }
}
