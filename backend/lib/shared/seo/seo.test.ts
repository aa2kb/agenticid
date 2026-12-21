import { describe, expect, it } from "vitest";
import { articles } from "@/lib/articles";
import { parsePost, posts } from "@/lib/blog/posts";
import { apiFallbackHtml } from "@/lib/seo/api-fallback";
import { robotsTxt, rssXml, sitemapEntries, sitemapXml } from "@/lib/seo/feeds";
import { blogPostSeo, jsonLdScript, pageHead } from "@/lib/seo/head";
import { aboutHead, blogHead, landingHead, noteHead, notesHead, notFoundHead, publicHeadFor } from "@/lib/seo/pages";

const post = parsePost(
  "2026-12-15-agent-inbox.md",
  "---\ntitle: Giving an agent an inbox\ndescription: How an agent gets its own email address.\ndate: 2026-12-15\nkeywords: [agent email]\nfaq:\n  - question: Does it cost?\n    answer: No.\n---\n\nText.\n",
);

const meta = (head: ReturnType<typeof pageHead>, key: string) => head.meta.find((m) => m.name === key || m.property === key)?.content;
const ld = (head: ReturnType<typeof pageHead>) => JSON.parse(head.script[0]!.innerHTML) as { "@graph"?: { "@type": string }[] } & Record<string, unknown>;

describe("page heads", () => {
  it("gives every landing page a unique title (60 characters at most), a description (155 at most), a canonical address and social tags", () => {
    const heads = [landingHead(), aboutHead(), notesHead(), blogHead(), ...articles.map((article) => noteHead(article.slug)!)];
    expect(new Set(heads.map((h) => h.title)).size).toBe(heads.length);
    expect(new Set(heads.map((h) => meta(h, "description"))).size).toBe(heads.length);
    for (const head of heads) {
      expect(head.title.length, head.title).toBeLessThanOrEqual(60);
      expect(meta(head, "description")!.length, head.title).toBeLessThanOrEqual(155);
      expect(head.link.some((l) => l.rel === "canonical" && l.href.startsWith("https://agenticid.cloud")), head.title).toBe(true);
      expect(meta(head, "og:title") && meta(head, "og:image") && meta(head, "twitter:card"), head.title).toBeTruthy();
      expect(meta(head, "robots")).toMatch(/^index, follow/);
    }
  });

  it("describes the landing page as an organisation, a website and a software application", () => {
    const types = ld(landingHead())["@graph"]!.map((node) => node["@type"]);
    expect(types).toEqual(expect.arrayContaining(["Organization", "WebSite", "SoftwareApplication"]));
  });

  it("marks an unknown page noindex and gives it no canonical address; an unknown guide has no head", () => {
    expect(meta(notFoundHead(), "robots")).toBe("noindex, nofollow");
    expect(notFoundHead().link).toEqual([]);
    expect(noteHead("nope")).toBeNull();
  });

  it("describes a post as BlogPosting with a breadcrumb and its FAQ, with the post's own address and dates", () => {
    const head = pageHead(blogPostSeo(post));
    expect(head.title).toBe("Giving an agent an inbox | AgenticID");
    expect(head.link.find((l) => l.rel === "canonical")?.href).toBe("https://agenticid.cloud/blog/agent-inbox");
    expect(meta(head, "og:type")).toBe("article");
    expect(meta(head, "article:published_time")).toBe("2026-12-15");
    expect(ld(head)["@graph"]!.map((node) => node["@type"])).toEqual(["BlogPosting", "BreadcrumbList", "FAQPage"]);
  });

  it("uses the post's own search title when it has one, or when the title is too long to take the site name", () => {
    expect(blogPostSeo({ ...post, seoTitle: "Agent inbox, explained" }).title).toBe("Agent inbox, explained");
    const long = "A very long title about giving every agent an inbox";
    expect(blogPostSeo({ ...post, title: long, seoTitle: long }).title).toBe(long);
  });

  it("gives client navigation the same head as each public page's server head, and none for other paths (issue 307)", () => {
    expect(publicHeadFor("/")).toEqual(landingHead());
    expect(publicHeadFor("/about")).toEqual(aboutHead());
    expect(publicHeadFor("/notes")).toEqual(notesHead());
    expect(publicHeadFor("/blog")).toEqual(blogHead());
    expect(publicHeadFor("/blog/")).toEqual(blogHead());
    for (const article of articles) expect(publicHeadFor(`/notes/${article.slug}`)).toEqual(noteHead(article.slug));
    for (const item of posts) expect(publicHeadFor(`/blog/${item.slug}`)).toEqual(pageHead(blogPostSeo(item)));
    const handoff = ld(publicHeadFor("/blog/ai-agent-handoff")!)["@graph"]!;
    expect(handoff.map((node) => node["@type"])).toEqual(["BlogPosting", "BreadcrumbList", "FAQPage"]);
    expect((handoff[2] as unknown as { mainEntity: unknown[] }).mainEntity).toHaveLength(3);
    const race = ld(publicHeadFor("/blog/ai-agent-race-conditions")!)["@graph"]!;
    expect(race.map((node) => node["@type"])).toEqual(["BlogPosting", "BreadcrumbList", "FAQPage"]);
    expect((race[2] as unknown as { mainEntity: unknown[] }).mainEntity).toHaveLength(3);
    for (const other of ["/blog/nope", "/notes/nope", "/sign-in", "/app", "/demo", "/request-access"]) expect(publicHeadFor(other), other).toBeUndefined();
  });

  it("escapes a closing script tag in structured data", () => {
    expect(jsonLdScript({ "@type": "Thing", name: "</script><b>" }).innerHTML).not.toContain("</script>");
  });
});

describe("sitemap, feed and robots.txt", () => {
  it("lists the landing site, the blog and posts once each, with dates", () => {
    const entries = sitemapEntries(null, [post]);
    const paths = entries.map((e) => e.path);
    expect(paths).toEqual(expect.arrayContaining(["/", "/about", "/notes", "/blog", "/blog/agent-inbox", ...articles.map((a) => `/notes/${a.slug}`)]));
    expect(new Set(paths).size).toBe(paths.length);
    const built = sitemapEntries([{ path: "/docs", lastmod: "2026-12-10" }], [post]).map((e) => e.path);
    expect(built).toEqual(["/docs", "/blog", "/blog/agent-inbox"]);
    const xml = sitemapXml([{ path: "/", lastmod: "2026-12-10" }, { path: "/blog/a&b", lastmod: "2026-12-11" }]);
    expect(xml).toContain("<loc>https://agenticid.cloud</loc>");
    expect(xml).toContain("<loc>https://agenticid.cloud/blog/a&amp;b</loc>");
    expect(xml).toContain("<lastmod>2026-12-11</lastmod>");
  });

  it("writes an RSS feed with one item per post", () => {
    const xml = rssXml([post]);
    expect(xml).toContain('<rss version="2.0"');
    expect(xml).toContain("<link>https://agenticid.cloud/blog/agent-inbox</link>");
    expect(xml).toContain("<pubDate>Tue, 15 Dec 2026");
    expect(rssXml([])).not.toContain("<item>");
  });

  it("names the sitemap on the site and lets crawlers read the app's noindex", () => {
    expect(robotsTxt("site")).toContain("Sitemap: https://agenticid.cloud/sitemap.xml");
    expect(robotsTxt("app")).not.toContain("Disallow");
  });
});

describe("apiFallbackHtml", () => {
  it("lists every operation by group, with its method and path, and escapes text", () => {
    const html = apiFallbackHtml({ paths: { "/v1/agents": { get: { summary: "List <agents>" }, post: { summary: "Create" } }, "/v1/mail/{id}": { delete: {} } } });
    expect(html).toContain("<h1>AgenticID API reference</h1>");
    expect(html).toContain("<h2>Agents</h2>");
    expect(html).toContain("<code>GET /v1/agents</code>: List &lt;agents&gt;");
    expect(html).toContain("<h2>Mail</h2>");
    expect(html).toContain("<code>DELETE /v1/mail/{id}</code>");
  });
});
