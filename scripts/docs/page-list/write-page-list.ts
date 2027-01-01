import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { articles } from "../../../backend/lib/shared/articles.ts";
import { addresses } from "../addresses.ts";
import { folders } from "../folders.ts";
import { lastChange } from "./last-change.ts";
import { listDocsPaths } from "./list-docs-paths.ts";

type Page = { path: string; lastmod: string };

function listSitePages(): readonly Page[] {
  const pagesChanged = lastChange("backend/lib/shared/seo/pages.ts");
  const notesChanged = lastChange("backend/lib/shared/articles.ts");
  return [
    { path: "/", lastmod: pagesChanged },
    { path: "/about", lastmod: pagesChanged },
    { path: "/notes", lastmod: notesChanged },
    ...articles.map(({ slug }) => ({ path: `/notes/${slug}`, lastmod: notesChanged })),
  ];
}

function describeDocsPage(path: string): Page {
  if (path === "") {
    return { path: addresses.docs, lastmod: lastChange("docs/content/docs/index.mdx") };
  }
  const source = `docs/content/docs/${path}`;
  const sources = path.startsWith("cli")
    ? ["docs/content/docs", "cli"]
    : [`${source}.mdx`, `${source}/index.mdx`];
  return { path: `${addresses.docs}/${path}`, lastmod: lastChange(...sources) };
}

/**
 * Writes the sitemap list: every public page of the landing site and the docs with the day it last changed in Git.
 * The Worker adds the blog and its posts (backend/routes/sitemap.xml.ts). The landing pages are the landing repo's,
 * served by its own Worker; their addresses stay listed here. Returns how many pages there are.
 */
export function writePageList(): number {
  const pages = [
    ...listSitePages(),
    ...listDocsPaths().map((path) => describeDocsPage(path)),
    { path: addresses.apiReference, lastmod: lastChange("backend/lib/api") },
  ];
  writeFileSync(join(folders.output, "pages.json"), `${JSON.stringify(pages, null, 2)}\n`);
  return pages.length;
}
