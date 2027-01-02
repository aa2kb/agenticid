import { expect, it } from "vitest";

import { parsePost } from "@/lib/blog/parse-post";

import { headMeta } from "../../../tests/support/head-meta";
import { blogPostSeo } from "./blog-post-seo";
import type { Head } from "./head";
import { pageHead } from "./page-head";

const post = parsePost(
  "2026-12-15-agent-inbox.md",
  "---\ntitle: Giving an agent an inbox\ndescription: How an agent gets its own email address.\ndate: 2026-12-15\nkeywords: [agent email]\nfaq:\n  - question: Does it cost?\n    answer: No.\n---\n\nText.\n",
);

const graph = (head: Head): Record<string, unknown>[] =>
  (JSON.parse(head.script[0]!.innerHTML) as { "@graph": Record<string, unknown>[] })["@graph"];

it("describes a post as BlogPosting with a breadcrumb and its FAQ, with the post's own address and dates", () => {
  const head = pageHead(blogPostSeo(post));
  expect(head.title).toBe("Giving an agent an inbox | AgenticID");
  expect(head.link.find((link) => link.rel === "canonical")?.href).toBe(
    "https://agenticid.cloud/blog/agent-inbox",
  );
  expect(headMeta(head, "og:type")).toBe("article");
  expect(headMeta(head, "article:published_time")).toBe("2026-12-15");
  expect(graph(head).map((node) => node["@type"])).toEqual([
    "BlogPosting",
    "BreadcrumbList",
    "FAQPage",
  ]);
});

it("leaves the questions out of a post without any, and counts its words", () => {
  const [posting, ...others] = graph(pageHead(blogPostSeo({ ...post, faq: [], body: "a b  c" })));
  expect(others.map((node) => node["@type"])).toEqual(["BreadcrumbList"]);
  expect(posting).toMatchObject({
    "@id": "https://agenticid.cloud/blog/agent-inbox#post",
    image: ["https://agenticid.cloud/og/agenticid.png"],
    wordCount: 3,
  });
});

it("uses the post's own search title when it has one, or when the title is too long to take the site name", () => {
  expect(blogPostSeo({ ...post, seoTitle: "Agent inbox, explained" }).title).toBe(
    "Agent inbox, explained",
  );
  const long = "A very long title about giving every agent an inbox";
  expect(blogPostSeo({ ...post, title: long, seoTitle: long }).title).toBe(long);
});
