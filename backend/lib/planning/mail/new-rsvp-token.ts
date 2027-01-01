/** 192 random bits; a multiple of three bytes, so base64 needs no padding. */
const TOKEN_BYTES = 24;

/** A fresh answer link secret, URL-safe. */
export function newRsvpToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));
  return btoa(String.fromCodePoint(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_");
}
