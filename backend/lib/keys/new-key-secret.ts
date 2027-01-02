import { KEY_PREFIX } from "./has-key-prefix";

const SECRET_BYTES = 32;

/** The key itself: 32 random bytes, in URL-safe base64, after the prefix. */
export function newKeySecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(SECRET_BYTES));
  const encoded = btoa(String.fromCodePoint(...bytes));
  return KEY_PREFIX + encoded.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
