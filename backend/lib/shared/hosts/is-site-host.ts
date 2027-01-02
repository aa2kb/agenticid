import { SITE_URL } from "@/lib/brand";

const SITE_HOST = new URL(SITE_URL).hostname;

/** The apex, which shows the landing site and the developer docs. */
export const isSiteHost = (url: URL): boolean => url.hostname === SITE_HOST;
