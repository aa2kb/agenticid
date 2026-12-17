const BASE = "https://app.invalid";

/**
 * `target` as a path of this site, or null. Parsed the way a browser does it, so "//host", "/\\host" and
 * paths with hidden tabs or newlines cannot send a person to another site after sign-in.
 */
export function safePath(target: string | null | undefined): string | null {
  if (!target?.startsWith("/")) return null;
  const url = new URL(target, BASE);
  if (url.origin !== BASE || url.pathname.startsWith("//")) return null;
  return url.pathname + url.search + url.hash;
}
