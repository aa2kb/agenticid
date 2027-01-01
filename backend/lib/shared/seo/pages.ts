/**
 * Heads this Worker still draws for public addresses. The landing site's pages (`/`, `/about`, `/notes`, `/blog`) and
 * their titles, descriptions and structured data live in the landing repo, which serves them on the apex (docs/domains.md).
 */
import { pageHead } from "@/lib/seo/head";
import type { Head } from "@/lib/seo/head";

/** Dates the Field notes guides were published (released with the redesign, docs/agentframe-template.md). */
export const NOTES_PUBLISHED = "2026-12-13";

export const notFoundHead = (): Head => ({
  ...pageHead({
    title: "Page not found | AgenticID",
    description: "This page does not exist. Go back to the AgenticID home page.",
    path: "/",
    noindex: true,
  }),
  link: [],
});
