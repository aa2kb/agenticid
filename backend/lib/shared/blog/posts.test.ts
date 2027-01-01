import { describe, expect, it } from "vitest";

import { parsePost, parsePosts, posts } from "@/lib/blog/posts";
import { blogPostSeo, pageHead } from "@/lib/seo/head";

const post = (front: string, body = "Some text about agents.\n") => `---\n${front}\n---\n\n${body}`;
const base =
  "title: Giving an agent an inbox\ndescription: How an agent gets its own email address.\ndate: 2026-12-15";

describe("parsePost", () => {
  it("reads a post: slug from the file name, defaults, and a first heading that repeats the title is dropped", () => {
    const parsed = parsePost(
      "backend/lib/shared/blog/posts/2026-12-15-agent-inbox.md",
      post(base, `# Giving an agent an inbox\n\n${"word ".repeat(440)}`),
    );
    expect(parsed).toMatchObject({
      slug: "agent-inbox",
      title: "Giving an agent an inbox",
      seoTitle: "Giving an agent an inbox",
      date: "2026-12-15",
      updated: "2026-12-15",
      category: "BLOG",
      author: "AgenticID",
      draft: false,
      readMinutes: 2,
    });
    expect(parsed.body.startsWith("word")).toBe(true);
  });

  it("reads keywords as a list or a comma text, categories in capitals, a faq and an image", () => {
    const parsed = parsePost(
      "a.md",
      post(
        `${base}\nslug: inbox\nkeywords: agent email, inbox\ncategory: Guide\nupdated: 2026-12-20\nimage: /blog/inbox.jpg\nimageAlt: A mailbox\nfaq:\n  - question: Does it cost?\n    answer: No.\n  - q: Why?\n    a: Because.`,
      ),
    );
    expect(parsed).toMatchObject({
      slug: "inbox",
      keywords: ["agent email", "inbox"],
      category: "GUIDE",
      updated: "2026-12-20",
      image: { src: "/blog/inbox.jpg", alt: "A mailbox" },
    });
    expect(parsed.faq).toEqual([
      { question: "Does it cost?", answer: "No." },
      { question: "Why?", answer: "Because." },
    ]);
  });

  it("names the file and the key when the front matter is not valid", () => {
    expect(() => parsePost("x.md", "no front matter")).toThrow(
      /x\.md: the file must start with a front matter block/,
    );
    expect(() => parsePost("x.md", post("description: d\ndate: 2026-12-15"))).toThrow(
      /x\.md: front matter "title" is missing/,
    );
    expect(() => parsePost("x.md", post(base.replace("2026-12-15", "15 Dec")))).toThrow(
      /"date" must be a date/,
    );
    expect(() => parsePost("x.md", post(`${base}\nslug: Bad Slug`))).toThrow(/slug/);
    expect(() => parsePost("x.md", post(`${base}\nimage: /a.jpg`))).toThrow(
      /"imageAlt" is missing/,
    );
    expect(() => parsePost("x.md", post(base, ""))).toThrow(/no text/);
  });
});

describe("parsePosts", () => {
  it("lists published posts newest first and skips drafts", () => {
    const list = parsePosts({
      "2026-12-15-a.md": post(base),
      "2026-12-18-b.md": post(base.replace("2026-12-15", "2026-12-18")),
      "2026-12-19-c.md": post(`${base}\ndraft: true`),
    });
    expect(list.map((item) => item.slug)).toEqual(["b", "a"]);
  });

  it("refuses two posts with the same address", () => {
    expect(() =>
      parsePosts({ "2026-12-15-a.md": post(base), "2026-12-16-a.md": post(base) }),
    ).toThrow(/slug "a"/);
  });
});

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
      expect(item.updated >= item.date, `${item.slug}: updated is before date`).toBe(true);
    }
  });
});

it("keeps the threading guide searchable with three visible answers and a link to the reply command", () => {
  const post = posts.find((item) => item.slug === "ai-agent-email-threading");
  expect(post).toMatchObject({
    title: "AI Agent Email Threading: Match Replies to Cases",
    date: "2026-12-18",
    keywords: ["AI agent email threading"],
    faqInBody: true,
  });
  expect(post?.faq).toHaveLength(3);
  expect(post?.body).toContain("https://agenticid.cloud/docs/cli/mail#agenticid-mail-reply");
  expect(pageHead(blogPostSeo(post!)).link).toContainEqual({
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
