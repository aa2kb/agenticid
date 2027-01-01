import { addresses } from "../addresses.ts";
import { renderPage } from "./render-page.ts";
import { seoTags } from "./seo-tags.ts";

const title = "API reference | AgenticID";

/** The two HTML pages, by file name. */
export const pages = {
  // The marker is replaced by the Worker with the text list of operations (middleware/00.hosts.ts). It sits outside Scalar's
  // element: Scalar hydrates any HTML it finds inside, which logged "Hydration completed but contains mismatches". init.js
  // removes the list when Scalar starts.
  "index.html": renderPage({
    body: `<!--api-fallback-->
<div id="app"></div>
<script src="/docs/api-reference/assets/scalar.js"></script>
<script src="/docs/api-reference/assets/init.js"></script>`,
    tags: seoTags(title),
    title,
  }),
  "404.html": renderPage({
    body: `<main class="missing"><h1>Page not found</h1>
<p><a href="${addresses.apiReference}">API reference</a> &middot; <a href="${addresses.docs}">Guides and CLI reference</a></p></main>`,
    tags: '  <meta name="robots" content="noindex, nofollow">\n',
    title: "Not found | AgenticID API reference",
  }),
} as const;
