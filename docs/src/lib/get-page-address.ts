import { SITE } from "./site";

/** The page's address on the apex: the docs are served under /docs and the page url is relative to it. */
export const getPageAddress = (url: string): string => `${SITE}/docs${url === "/" ? "" : url}`;
