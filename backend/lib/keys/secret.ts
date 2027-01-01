/**
 * The key itself: 32 random bytes after a prefix. Only its SHA-256 is stored (the key is random, so no salt or
 * slow hash is needed). New keys start with `ia_live_`; `ia_test_` keys issued earlier keep working.
 */
export const KEY_PREFIX = "ia_live_";
const OLD_PREFIX = "ia_test_";
const SHOWN = KEY_PREFIX.length + 6;

export const hasKeyPrefix = (secret: string): boolean =>
  secret.startsWith(KEY_PREFIX) || secret.startsWith(OLD_PREFIX);

export function newKeySecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return (
    KEY_PREFIX +
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "")
  );
}

export async function hashKey(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** What may be shown later to recognise a key. */
export const shownPrefix = (secret: string): string => secret.slice(0, SHOWN);
