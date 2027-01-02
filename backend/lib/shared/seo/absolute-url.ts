import { SITE_URL } from "@/lib/brand";

/** The full address of a path on the apex; an address that is already full stays as it is. */
export const absoluteUrl = (path: string): string =>
  /^https?:\/\//.test(path) ? path : `${SITE_URL}${path === "/" ? "" : path}`;
