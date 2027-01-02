/** Whether a path is this address or below it; only whole path segments count (`/docsx` is not under `/docs`). */
export const isUnder = (pathname: string, base: string): boolean =>
  pathname === base || pathname.startsWith(`${base}/`);
