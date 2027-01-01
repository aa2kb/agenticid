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

/**
 * The retired console prefix: `/app` and anything below it. A real 404 on every host, never a redirect, and never a
 * return address after sign-in (docs/domains.md). Kept here, free of any domain, because the self-hosted console bundles it.
 */
export const isRetiredAppPath = (pathname: string): boolean =>
  pathname === "/app" || pathname.startsWith("/app/");
