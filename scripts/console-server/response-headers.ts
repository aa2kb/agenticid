import type { IncomingHttpHeaders, OutgoingHttpHeaders } from "node:http";

import type { Settings } from "./settings.ts";

const passed = /^(content-[\w-]+|location|x-voidpages[\w-]*|accept-ranges)$/;

/** A redirect inside the backend becomes the same path on the console's own address. */
function ownLocation(location: string, { api, origin }: Settings): string {
  const url = new URL(location, api);
  if (url.origin !== api.origin) return location;
  return origin.origin + url.pathname + url.search + url.hash;
}

/** The backend's headers that reach the browser. Sample mode sets no cookies. */
export function responseHeaders(
  headers: IncomingHttpHeaders,
  settings: Settings,
): OutgoingHttpHeaders {
  const kept = Object.entries(headers).filter(
    ([name]) => passed.test(name) || (!settings.isSample && name === "set-cookie"),
  );
  const { location = "" } = headers;
  const redirect = location === "" ? {} : { location: ownLocation(location, settings) };
  return { ...Object.fromEntries(kept), ...redirect };
}
