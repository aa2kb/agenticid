// Builds both developer-docs sites into backend/public/_sites/ (generated, git-ignored), which
// `vite build` copies into dist/client and the Worker serves through the ASSETS binding
// (middleware/00.hosts.ts):
//
//   backend/public/_sites/docs/           Fumadocs static export from docs/ (served at https://agenticid.cloud/docs)
//   backend/public/_sites/api-reference/  Scalar API Reference, bundled from npm, no CDN (served at https://agenticid.cloud/docs/api-reference)
//
// Run by `pnpm run build:docs`, which `pnpm run build`, CI and the deploy workflow call.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { headerBlock, HEADER_CSS } from "../../docs/shared/site-header.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const site = join(root, "docs");
const out = join(root, "backend/public/_sites");

const PRODUCT = "https://agenticid.cloud";
const DOCS_PATH = "/docs";
const API_REFERENCE_PATH = "/docs/api-reference";

function run(args, cwd) {
  const r = spawnSync(args[0], args.slice(1), {
    cwd,
    stdio: "inherit",
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  if (r.status !== 0) {
    console.error(`docs build: "${args.join(" ")}" failed`);
    process.exit(r.status ?? 1);
  }
}

// 1. Fumadocs site (generates the CLI reference from cli/src/commands.ts first).
run(["pnpm", "install", "--frozen-lockfile"], site); // its own lockfile (docs/pnpm-lock.yaml)
run(["pnpm", "run", "build"], site);

rmSync(out, { recursive: true, force: true });
cpSync(join(site, "out"), join(out, "docs"), { recursive: true });

// 2. Scalar API Reference: the browser bundle from the @scalar/api-reference package (MIT).
const scalar = join(site, "node_modules/@scalar/api-reference/dist/browser/standalone.js");
if (!existsSync(scalar)) {
  console.error("docs build: @scalar/api-reference is not installed in docs/");
  process.exit(1);
}
const api = join(out, "api-reference");
mkdirSync(join(api, "assets"), { recursive: true });
cpSync(scalar, join(api, "assets/scalar.js"));

const API_DESCRIPTION =
  "The AgenticID HTTP API: every operation with its request, response and the matching agenticid command.";
const OG_IMAGE = `${PRODUCT}/og/agenticid.png`;

// Search and sharing tags of the API reference page : canonical address, Open Graph, Twitter card
// and structured data (TechArticle and BreadcrumbList), the same set the Fumadocs pages carry.
const apiSeo = (title) => {
  const url = `${PRODUCT}${API_REFERENCE_PATH}`;
  const ld = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TechArticle",
        headline: "AgenticID API reference",
        description: API_DESCRIPTION,
        url,
        mainEntityOfPage: url,
        inLanguage: "en",
        publisher: {
          "@type": "Organization",
          name: "AgenticID",
          url: PRODUCT,
          logo: `${PRODUCT}/icon-512.png`,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { name: "AgenticID", item: PRODUCT },
          { name: "Docs", item: `${PRODUCT}${DOCS_PATH}` },
          { name: "API reference", item: url },
        ].map((c, i) => ({ "@type": "ListItem", position: i + 1, ...c })),
      },
    ],
  }).replaceAll("<", String.raw`\u003c`);
  return `  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="AgenticID">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${API_DESCRIPTION}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${OG_IMAGE}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="AgenticID: a work identity for every AI agent">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${API_DESCRIPTION}">
  <meta name="twitter:image" content="${OG_IMAGE}">
  <script type="application/ld+json">${ld}</script>
`;
};

const page = (title, body, seo = "") => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${API_DESCRIPTION}">
${seo}  <link rel="icon" href="${PRODUCT}/favicon.ico">
  <link rel="stylesheet" href="/docs/api-reference/assets/site.css">
</head>
<body>
${headerBlock()}
${body}
</body>
</html>
`;

writeFileSync(
  join(api, "index.html"),
  page(
    "API reference | AgenticID",
    // The marker is replaced by the Worker with the text list of operations (middleware/00.hosts.ts). It sits outside Scalar's
    // element: Scalar hydrates any HTML it finds inside, which logged "Hydration completed but contains mismatches". init.js
    // removes the list when Scalar starts.
    `<!--api-fallback-->
<div id="app"></div>
<script src="/docs/api-reference/assets/scalar.js"></script>
<script src="/docs/api-reference/assets/init.js"></script>`,
    apiSeo("API reference | AgenticID"),
  ),
);

writeFileSync(
  join(api, "404.html"),
  page(
    "Not found | AgenticID API reference",
    `<main class="missing"><h1>Page not found</h1>
<p><a href="${API_REFERENCE_PATH}">API reference</a> &middot; <a href="${DOCS_PATH}">Guides and CLI reference</a></p></main>`,
    '  <meta name="robots" content="noindex, nofollow">\n',
  ),
);

writeFileSync(
  join(api, "assets/init.js"),
  `// Same-origin spec (served by the Worker, with the CLI x-codeSamples). Nothing is loaded from a CDN and
// no request goes to Scalar: fonts, telemetry, the proxy and the hosted agent are all off.
// The text list of operations (for crawlers and readers without JavaScript) gives way to the interactive reference.
var apiFallback = document.querySelector("main.api-fallback");
if (apiFallback) apiFallback.remove();
Scalar.createApiReference("#app", {
  url: "/api/openapi.json",
  withDefaultFonts: false,
  telemetry: false,
  agent: { disabled: true },
  mcp: { disabled: true },
  showDeveloperTools: "never",
  hideDownloadButton: false,
  metaData: { title: "API reference | AgenticID" },
});

// On phones Scalar shows its own button (the hamburger under our header) that opens the list of API operations and the
// search. Scalar names it "Open Menu" (and "Close Menu" once open), the same as the site menu was named, so the text
// Scalar already renders for screen readers is replaced: "API navigation" / "Close API navigation". site.css shows it
// next to the icon; the site menu keeps "Site menu".
(function () {
  var NAMES = { "Open Menu": "API navigation", "Close Menu": "Close API navigation" };
  function rename() {
    var labels = document.querySelectorAll("#app button > .sr-only");
    for (var i = 0; i < labels.length; i++) {
      var next = NAMES[labels[i].textContent];
      if (next) labels[i].textContent = next;
    }
  }
  new MutationObserver(rename).observe(document.getElementById("app"), { childList: true, subtree: true, characterData: true });
  rename();
})();
`,
);

writeFileSync(
  join(api, "assets/site.css"),
  `${HEADER_CSS}
:root { color-scheme: light dark; }
body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
html body [data-scalar-scroll-header] header > button.scalar-icon-button { width: auto; height: 44px; aspect-ratio: auto; display: flex; align-items: center; gap: 8px; padding: 0 10px; }
html body [data-scalar-scroll-header] header > button.scalar-icon-button > svg { width: 20px; height: 20px; flex: none; }
html body [data-scalar-scroll-header] header > button.scalar-icon-button > .sr-only { position: static; width: auto; height: auto; margin: 0; padding: 0; overflow: visible; clip: auto; clip-path: none; white-space: nowrap; font-size: 13px; font-weight: 500; }
.missing { max-width: 560px; margin: 80px auto; padding: 0 20px; }
/* Scalar draws the introduction's description lazily behind a 760px placeholder that collapses about a second after
   load, pulling every operation below it up the page (a 0.137 layout shift at 768px, issue 353). The placeholder holds no
   content, so it takes no height; the description still renders in its place when Scalar fills it in. */
#app [data-testid="lazy-container"][data-placeholder="true"][id$="/description/introduction"] { height: 0 !important; }
`,
);

// 3. The sitemap list: every public page of the landing site and the docs with the day it last changed in git. The Worker
// adds the blog and its posts (backend/routes/sitemap.xml.ts); backend/public/_sites/pages.json is generated and git-ignored like the rest.
// The landing pages themselves are the landing repo's (served by its own Worker); their addresses stay listed here.
const today = new Date().toISOString().slice(0, 10);
function lastChange(...paths) {
  const r = spawnSync("git", ["log", "-1", "--format=%cs", "--", ...paths], {
    cwd: root,
    encoding: "utf8",
  });
  const day = r.status === 0 ? r.stdout.trim() : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : today;
}
const { articles } = await import(pathToFileURL(join(root, "backend/lib/shared/articles.ts")).href);
const notesChanged = lastChange("backend/lib/shared/articles.ts");
const pages = [
  { path: "/", lastmod: lastChange("backend/lib/shared/seo/pages.ts") },
  { path: "/about", lastmod: lastChange("backend/lib/shared/seo/pages.ts") },
  { path: "/notes", lastmod: notesChanged },
  ...articles.map((article) => ({ path: `/notes/${article.slug}`, lastmod: notesChanged })),
];
const cliChanged = lastChange("docs/content/docs", "cli");
const htmlFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === "_next"
        ? []
        : htmlFiles(join(dir, e.name))
      : e.name.endsWith(".html")
        ? [join(dir, e.name)]
        : [],
  );
const docsPaths = htmlFiles(join(out, "docs"))
  .map((file) =>
    relative(join(out, "docs"), file)
      .replace(/\.html$/, "")
      .replace(/(^|\/)index$/, ""),
  )
  .filter((path) => path !== "404" && path !== "_not-found")
  .sort();
for (const path of docsPaths) {
  const source = path
    ? [`docs/content/docs/${path}.mdx`, `docs/content/docs/${path}/index.mdx`]
    : ["docs/content/docs/index.mdx"];
  pages.push({
    path: path ? `${DOCS_PATH}/${path}` : DOCS_PATH,
    lastmod: path.startsWith("cli") ? cliChanged : lastChange(...source),
  });
}
pages.push({ path: API_REFERENCE_PATH, lastmod: lastChange("backend/lib/api") });
writeFileSync(join(out, "pages.json"), `${JSON.stringify(pages, null, 2)}\n`);

console.log(
  `developer docs built into backend/public/_sites (docs, api-reference); ${pages.length} pages listed for the sitemap`,
);
