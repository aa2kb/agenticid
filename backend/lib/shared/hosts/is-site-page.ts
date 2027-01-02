import { DOCS_PATH } from "./developer-sites";
import { isUnder } from "./is-under";

/** The developer docs, and the landing site's own pages, which the landing Worker serves (docs/domains.md). */
const SITE_PAGES = [DOCS_PATH, "/about", "/notes", "/blog"];

/** Whether a path is a page of the apex; the app host sends it there. */
export const isSitePage = (pathname: string): boolean =>
  SITE_PAGES.some((page) => isUnder(pathname, page));
