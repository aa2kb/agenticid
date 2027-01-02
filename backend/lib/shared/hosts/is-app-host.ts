import { APP_URL } from "@/lib/brand";

const APP_HOST = new URL(APP_URL).hostname;

/** The app's own host: its pages are never indexed (backend/lib/answers/finish-answer.ts sends `X-Robots-Tag: noindex`). */
export const isAppHost = (url: URL): boolean => url.hostname === APP_HOST;
