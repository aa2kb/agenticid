import { describe, expect, it } from "vitest";

import { posts } from "@/lib/blog/posts";
import { blogPostSeo } from "@/lib/seo/blog-post-seo";
import { pageHead } from "@/lib/seo/page-head";

describe("the posts in content/blog", () => {
  it("publishes the permissions walkthrough with its three FAQ entries and invitation link (#251)", () => {
    const article = posts.find((item) => item.slug === "ai-agent-permissions");
    expect(article).toMatchObject({
      title: "AI Agent Permissions: One Key per Agent",
      date: "2026-12-17",
      faqInBody: true,
    });
    expect(article?.faq).toHaveLength(3);
    expect(article?.body).toContain("[request access](https://app.agenticid.cloud/request-access)");
  });

  it("each has a unique page title of up to 60 characters, a description of up to 155 and the tags search needs", () => {
    const titles = new Set<string>();
    for (const item of posts) {
      const head = pageHead(blogPostSeo(item));
      expect(
        head.title.length,
        `${item.slug}: title is ${head.title.length} characters`,
      ).toBeLessThanOrEqual(60);
      expect(
        item.description.length,
        `${item.slug}: description is ${item.description.length} characters`,
      ).toBeLessThanOrEqual(155);
      expect(titles.has(head.title), `${item.slug}: title is not unique`).toBe(false);
      titles.add(head.title);
      expect(
        Date.parse(item.updated),
        `${item.slug}: updated is before date`,
      ).toBeGreaterThanOrEqual(Date.parse(item.date));
    }
  });
});

it("keeps the threading guide searchable with three visible answers and a link to the reply command", () => {
  const article = posts.find((item) => item.slug === "ai-agent-email-threading");
  expect(article).toMatchObject({
    title: "AI Agent Email Threading: Match Replies to Cases",
    date: "2026-12-18",
    keywords: ["AI agent email threading"],
    faqInBody: true,
  });
  expect(article?.faq).toHaveLength(3);
  expect(article?.body).toContain("https://agenticid.cloud/docs/cli/mail#agenticid-mail-reply");
  expect(pageHead(blogPostSeo(article!)).link).toContainEqual({
    rel: "canonical",
    href: "https://agenticid.cloud/blog/ai-agent-email-threading",
  });
});

it("publishes the attachment guide with one inline FAQ and a canonical address", () => {
  const article = posts.find((item) => item.slug === "ai-agent-email-attachments");
  expect(article).toMatchObject({
    title: "AI Agent Email Attachments: From Inbox to Drive",
    date: "2026-12-19",
    keywords: ["AI agent email attachments"],
    faqInBody: true,
  });
  expect(article?.faq).toHaveLength(3);
  expect(article?.faq[2]?.answer).not.toContain("Try the workflow");
  const seo = blogPostSeo(article!);
  expect(seo.jsonLd).toContainEqual(expect.objectContaining({ "@type": "FAQPage" }));
  expect(pageHead(seo).link).toContainEqual({
    rel: "canonical",
    href: "https://agenticid.cloud/blog/ai-agent-email-attachments",
  });
});

it("publishes the handoff guide with three FAQ answers, its code examples and a canonical address", () => {
  const article = posts.find((item) => item.slug === "ai-agent-handoff");
  expect(article).toMatchObject({
    title: "AI Agent Handoff: Who Replies to the Customer?",
    date: "2026-12-20",
    keywords: ["AI agent handoff"],
    faqInBody: true,
  });
  expect(article?.faq.map((item) => item.question)).toEqual([
    "What context should one AI agent pass to another?",
    "What if Bookings can see the task but can't read the schedule?",
    "What if the task is done but the answer is missing?",
  ]);
  expect(article?.faq[2]?.answer).not.toContain("Try the handoff");
  expect(article?.body.match(/^```bash$/gm)).toHaveLength(5);
  expect(article?.body).toContain("[Tasks guide](https://agenticid.cloud/docs/guides/tasks)");
  const seo = blogPostSeo(article!);
  expect(seo.jsonLd).toContainEqual(expect.objectContaining({ "@type": "FAQPage" }));
  expect(seo.jsonLd).toContainEqual(expect.objectContaining({ "@type": "BlogPosting" }));
  expect(pageHead(seo).link).toContainEqual({
    rel: "canonical",
    href: "https://agenticid.cloud/blog/ai-agent-handoff",
  });
});

it("publishes the race conditions guide with three FAQ answers, both edit orders and a canonical address (issue 322)", () => {
  const article = posts.find((item) => item.slug === "ai-agent-race-conditions");
  expect(article).toMatchObject({
    title: "AI Agent Race Conditions: Two Edits to One Order",
    description:
      "See how two AI agents can update a shared order, catch a stale packing count and decide when to retry a database edit.",
    date: "2026-12-21",
    keywords: ["AI agent race conditions"],
    faqInBody: true,
  });
  expect(article?.faq.map((item) => item.question)).toEqual([
    "Can two agents edit different fields on the same row?",
    "How does the version check work through the API?",
    "Does a successful update mean the customer got an email?",
  ]);
  expect(article?.faq[2]?.answer).not.toContain("Try AgenticID");
  expect(article?.body.match(/^```bash$/gm)).toHaveLength(5);
  expect(article?.body).toContain("## Let the email arrive first");
  expect(article?.body).toContain("## What if Packing saves first?");
  expect(article?.body).toContain(
    "(https://agenticid.cloud/docs/api-reference#tag/databases/PATCH/v1/databases/%7Bid%7D/tables/%7Btable%7D/rows/%7Brow%7D)",
  );
  const seo = blogPostSeo(article!);
  expect(seo.jsonLd).toContainEqual(expect.objectContaining({ "@type": "FAQPage" }));
  expect(seo.jsonLd).toContainEqual(expect.objectContaining({ "@type": "BlogPosting" }));
  expect(pageHead(seo).link).toContainEqual({
    rel: "canonical",
    href: "https://agenticid.cloud/blog/ai-agent-race-conditions",
  });
});
