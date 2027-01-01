import { describe, expect, it } from "vitest";

import { articles } from "@/lib/articles";
import { parsePost } from "@/lib/blog/posts";
import { apiFallbackHtml } from "@/lib/seo/api-fallback";
import { robotsTxt, sitemapEntries, sitemapXml } from "@/lib/seo/feeds";
import { blogPostSeo, jsonLdScript, pageHead } from "@/lib/seo/head";
import { notFoundHead } from "@/lib/seo/pages";

const post = parsePost(
  "2026-12-15-agent-inbox.md",
  "---\ntitle: Giving an agent an inbox\ndescription: How an agent gets its own email address.\ndate: 2026-12-15\nkeywords: [agent email]\nfaq:\n  - question: Does it cost?\n    answer: No.\n---\n\nText.\n",
);

const meta = (head: ReturnType<typeof pageHead>, key: string): string | undefined =>
  head.meta.find((m) => m.name === key || m.property === key)?.content;
const ld = (head: ReturnType<typeof pageHead>) =>
  JSON.parse(head.script[0]!.innerHTML) as { "@graph"?: { "@type": string }[] } & Record<
    string,
    unknown
  >;

describe("page heads", () => {
  it("marks an unknown page noindex and gives it no canonical address", () => {
    expect(meta(notFoundHead(), "robots")).toBe("noindex, nofollow");
    expect(notFoundHead().link).toEqual([]);
  });

  it("describes a post as BlogPosting with a breadcrumb and its FAQ, with the post's own address and dates", () => {
    const head = pageHead(blogPostSeo(post));
    expect(head.title).toBe("Giving an agent an inbox | AgenticID");
    expect(head.link.find((l) => l.rel === "canonical")?.href).toBe(
      "https://agenticid.cloud/blog/agent-inbox",
    );
    expect(meta(head, "og:type")).toBe("article");
    expect(meta(head, "article:published_time")).toBe("2026-12-15");
    expect(ld(head)["@graph"]!.map((node) => node["@type"])).toEqual([
      "BlogPosting",
      "BreadcrumbList",
      "FAQPage",
    ]);
  });

  it("uses the post's own search title when it has one, or when the title is too long to take the site name", () => {
    expect(blogPostSeo({ ...post, seoTitle: "Agent inbox, explained" }).title).toBe(
      "Agent inbox, explained",
    );
    const long = "A very long title about giving every agent an inbox";
    expect(blogPostSeo({ ...post, title: long, seoTitle: long }).title).toBe(long);
  });

  it("escapes a closing script tag in structured data", () => {
    expect(jsonLdScript({ "@type": "Thing", name: "</script><b>" }).innerHTML).not.toContain(
      "</script>",
    );
  });
});

describe("sitemap and robots.txt", () => {
  it("lists the landing site, the blog and posts once each, with dates", () => {
    const entries = sitemapEntries(null, [post]);
    const paths = entries.map((e) => e.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        "/",
        "/about",
        "/notes",
        "/blog",
        "/blog/agent-inbox",
        ...articles.map((a) => `/notes/${a.slug}`),
      ]),
    );
    expect(new Set(paths).size).toBe(paths.length);
    const built = sitemapEntries([{ path: "/docs", lastmod: "2026-12-10" }], [post]).map(
      (e) => e.path,
    );
    expect(built).toEqual(["/docs", "/blog", "/blog/agent-inbox"]);
    const xml = sitemapXml([
      { path: "/", lastmod: "2026-12-10" },
      { path: "/blog/a&b", lastmod: "2026-12-11" },
    ]);
    expect(xml).toContain("<loc>https://agenticid.cloud</loc>");
    expect(xml).toContain("<loc>https://agenticid.cloud/blog/a&amp;b</loc>");
    expect(xml).toContain("<lastmod>2026-12-11</lastmod>");
  });

  it("names the sitemap on the site and lets crawlers read the app's noindex", () => {
    expect(robotsTxt("site")).toContain("Sitemap: https://agenticid.cloud/sitemap.xml");
    expect(robotsTxt("app")).not.toContain("Disallow");
  });
});

describe("apiFallbackHtml", () => {
  it("lists every operation by group, with its method and path, and escapes text", () => {
    const html = apiFallbackHtml({
      paths: {
        "/v1/agents": { get: { summary: "List <agents>" }, post: { summary: "Create" } },
        "/v1/mail/{id}": { delete: {} },
      },
    });
    expect(html).toContain("<h1>AgenticID API reference</h1>");
    expect(html).toContain("<h2>Agents</h2>");
    expect(html).toContain("<code>GET /v1/agents</code>: List &lt;agents&gt;");
    expect(html).toContain("<h2>Mail</h2>");
    expect(html).toContain("<code>DELETE /v1/mail/{id}</code>");
  });
});
