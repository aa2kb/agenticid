import type { IncomingHttpHeaders, OutgoingHttpHeaders } from "node:http";

import type { Settings } from "./settings.ts";
import type { Visit } from "./visit.ts";

const passed = /^(accept|content-type|content-length|range|x-voidpages[\w-]*)$/;
const signIn = /^(cookie|authorization)$/;

/** The headers the backend gets. Sample mode never passes a sign-in on. */
export function requestHeaders(
  headers: IncomingHttpHeaders,
  { api, isSample, visit }: Settings & { visit: Visit },
): OutgoingHttpHeaders {
  const kept = Object.entries(headers).filter(
    ([name]) => passed.test(name) || (!isSample && signIn.test(name)),
  );
  const isNamed = !visit.isRead || visit.origin !== undefined;
  return { ...Object.fromEntries(kept), ...(isNamed ? { origin: api.origin } : {}) };
}
