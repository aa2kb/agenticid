const DIGEST_BYTES = 12;

/** The first bytes of the SHA-256 of a text, as hex: enough to notice a change, never a secret. */
export async function digest(text: string, size = DIGEST_BYTES): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash).slice(0, size), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
