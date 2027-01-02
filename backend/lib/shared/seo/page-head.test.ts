import { expect, it } from "vitest";

import { headMeta } from "../../../tests/support/head-meta";
import { pageHead } from "./page-head";

const page = { title: "About", description: "Who we are.", path: "/about" };
const image = { url: "https://images.example/a.png", alt: "A" };

it("shows a plain page to search engines, with the site's own picture", () => {
  const head = pageHead(page);
  expect(headMeta(head, "robots")).toBe("index, follow, max-image-preview:large");
  expect(headMeta(head, "og:type")).toBe("website");
  expect(headMeta(head, "og:image")).toBe("https://agenticid.cloud/og/agenticid.png");
  expect(headMeta(head, "og:image:width")).toBe("1200");
  expect(headMeta(head, "og:image:height")).toBe("630");
  expect(head.link).toEqual([{ rel: "canonical", href: "https://agenticid.cloud/about" }]);
  expect(head.script).toEqual([]);
});

it("names the size of a picture only when both sides are known", () => {
  expect(headMeta(pageHead({ ...page, image }), "og:image:width")).toBeUndefined();
  const wide = pageHead({ ...page, image: { ...image, width: 600 } });
  expect(headMeta(wide, "og:image:width")).toBeUndefined();
});

it("dates an article and nothing else", () => {
  const dates = { published: "2026-12-15", modified: "2026-12-16" };
  const article = pageHead({ ...page, ...dates, type: "article" });
  expect(headMeta(article, "article:published_time")).toBe("2026-12-15");
  expect(headMeta(article, "article:modified_time")).toBe("2026-12-16");
  expect(headMeta(pageHead({ ...page, ...dates }), "article:published_time")).toBeUndefined();
});

it("links the blog's feed where a page asks for it", () => {
  expect(pageHead({ ...page, rss: true }).link[1]).toEqual({
    rel: "alternate",
    type: "application/rss+xml",
    title: "AgenticID blog",
    href: "https://agenticid.cloud/blog/rss.xml",
  });
});
