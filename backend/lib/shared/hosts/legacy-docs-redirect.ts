import {
  API_REFERENCE_URL,
  DOCS_URL,
  LEGACY_API_REFERENCE_URL,
  LEGACY_DOCS_URL,
  SITE_URL,
} from "@/lib/brand";

const LEGACY_DOCS_HOST = new URL(LEGACY_DOCS_URL).hostname;
const LEGACY_API_REFERENCE_HOST = new URL(LEGACY_API_REFERENCE_URL).hostname;
/** The one dynamic path the docs need: the OpenAPI document (with the CLI x-codeSamples), same-origin for the Scalar page. */
const OPENAPI_PATH = "/api/openapi.json";

/** Where an address of one of the two old docs hosts is on the apex now, or null for any other host. Deep links keep working. */
export function legacyDocsRedirect({ hostname, pathname, search }: URL): string | null {
  const rest = (pathname === "/" ? "" : pathname) + search;
  if (hostname === LEGACY_DOCS_HOST) return DOCS_URL + rest;
  if (hostname !== LEGACY_API_REFERENCE_HOST) return null;
  return pathname === OPENAPI_PATH ? SITE_URL + pathname + search : API_REFERENCE_URL + rest;
}
