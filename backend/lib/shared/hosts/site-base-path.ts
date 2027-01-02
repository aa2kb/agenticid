import { API_REFERENCE_PATH, DOCS_PATH } from "./developer-sites";
import type { DeveloperSite } from "./developer-sites";

/** The address a developer site is served under, on the apex. */
export const siteBasePath = (site: DeveloperSite): string =>
  site === "api-reference" ? API_REFERENCE_PATH : DOCS_PATH;
