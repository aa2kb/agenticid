/**
 * The retired console prefix: `/app` and anything below it. A real 404 on every host, never a redirect, and never a
 * return address after sign-in (docs/domains.md). Kept here, free of any domain, because the self-hosted console bundles it.
 */
export const isRetiredAppPath = (pathname: string): boolean =>
  pathname === "/app" || pathname.startsWith("/app/");
