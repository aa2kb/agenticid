/**
 * Builds both developer-docs sites into backend/public/_sites/ (generated, ignored by Git), which `vite build` copies
 * into dist/client and the Worker serves through the ASSETS binding (middleware/00.hosts.ts):
 *
 *   docs/           Fumadocs static export from docs/ (served at https://agenticid.cloud/docs)
 *   api-reference/  Scalar API Reference, bundled from npm, no CDN (served at https://agenticid.cloud/docs/api-reference)
 *   pages.json      the page list of the sitemap
 *
 * Run by `pnpm run build:docs`, which `pnpm run build` and the release call.
 */
import { buildApiReference } from "./api-reference/build-api-reference.ts";
import { buildGuides } from "./build-guides.ts";
import { writePageList } from "./page-list/write-page-list.ts";

buildGuides();
buildApiReference();
const count = writePageList();
console.log(
  `developer docs built into backend/public/_sites (docs, api-reference); ${count} pages listed for the sitemap`,
);
