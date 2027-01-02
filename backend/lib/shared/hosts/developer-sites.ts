import { API_REFERENCE_URL, DOCS_URL } from "@/lib/brand";

/** The developer sites: static files built into public/_sites/<site>/ (scripts/docs/build.ts), served by middleware/00.hosts.ts. */
export type DeveloperSite = "docs" | "api-reference";
export const SITES_PREFIX = "/_sites";

/** Where each developer site is on the apex. */
export const DOCS_PATH = new URL(DOCS_URL).pathname;
export const API_REFERENCE_PATH = new URL(API_REFERENCE_URL).pathname;
