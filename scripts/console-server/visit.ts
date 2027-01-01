import type { IncomingMessage } from "node:http";

/** The parts of a request that decide how it is answered. */
export type Visit = {
  host: string | undefined;
  /** True when the console asks for a screen's data instead of the screen. */
  isPageData: boolean;
  isRead: boolean;
  origin: string | undefined;
  path: string;
  url: string;
};

/** Reads those parts from a Node request. */
export function describeVisit({ headers, method = "", url = "" }: IncomingMessage): Visit {
  return {
    host: headers.host,
    isPageData: headers["x-voidpages"] === "true",
    isRead: ["GET", "HEAD"].includes(method),
    origin: headers.origin,
    path: url.replace(/\?.*$/s, ""),
    url,
  };
}
