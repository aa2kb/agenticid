/** Product name shared by the marketing and auth pages. */
export const PRODUCT_NAME = "AgenticID";

/** Production address. Clerk session tokens must be minted for it (backend/lib/auth-config.ts). */
export const APP_URL = "https://app.agenticid.cloud";
/** The landing page, on the apex domain (backend/lib/shared/hosts.ts). */
export const SITE_URL = "https://agenticid.cloud";
/** The developer docs, on the apex (backend/lib/shared/hosts.ts): guides and CLI reference, and the API reference. */
export const DOCS_URL = `${SITE_URL}/docs`;
export const API_REFERENCE_URL = `${SITE_URL}/docs/api-reference`;
/** The two hosts the docs used to have; they now redirect (301) to DOCS_URL and API_REFERENCE_URL. */
export const LEGACY_DOCS_URL = "https://docs.agenticid.cloud";
export const LEGACY_API_REFERENCE_URL = "https://api-reference.agenticid.cloud";
/** Shared mail domain: `<agent>.<workspace>@mail.agenticid.cloud`. */
export const MAIL_DOMAIN = "mail.agenticid.cloud";

/** Where signed-in users land: the console home, the root of the app host. There is no `/app` path (docs/domains.md). */
export const APP_PATH = "/";
export const SIGN_IN_PATH = "/sign-in";
/** Ends the server's session, then shows sign-in (routes/sign-out.ts). */
export const SIGN_OUT_PATH = "/sign-out";
