import { describe, expect, it } from "vitest";

import { blogPostFile, POST_SETTINGS } from "../../../tests/support/blog-post-file";
import type { BlogPost } from "./blog-post";
import { parsePost } from "./parse-post";

const parsed = (front: string, body?: string): BlogPost =>
  parsePost("x.md", blogPostFile(front, body));

describe("parsePost", () => {
  it("reads a post: slug from the file name, defaults, and a first heading that repeats the title is dropped", () => {
    const post = parsePost(
      "backend/lib/shared/blog/posts/2026-12-15-agent-inbox.md",
      blogPostFile(POST_SETTINGS, `# Giving an agent an inbox\n\n${"word ".repeat(440)}`),
    );
    expect(post).toMatchObject({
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
    expect(post.body.startsWith("word")).toBe(true);
  });

  it("reads keywords as a list or a comma text, categories in capitals, a faq and an image", () => {
    const post = parsed(
      `${POST_SETTINGS}\nslug: inbox\nkeywords: agent email, inbox\ncategory: Guide\nupdated: 2026-12-20\nimage: /blog/inbox.jpg\nimageAlt: A mailbox\nfaq:\n  - question: Does it cost?\n    answer: No.\n  - q: Why?\n    a: Because.`,
    );
    expect(post).toMatchObject({
      slug: "inbox",
      keywords: ["agent email", "inbox"],
      category: "GUIDE",
      updated: "2026-12-20",
      image: { src: "/blog/inbox.jpg", alt: "A mailbox" },
    });
    expect(post.faq).toEqual([
      { question: "Does it cost?", answer: "No." },
      { question: "Why?", answer: "Because." },
    ]);
  });
});

describe("the FAQ of a post", () => {
  const body = "Text.\n\n## FAQ\n\n### Is it free?\n\nNo.\n";

  it("comes from the post's own section when the front matter lists none", () => {
    const post = parsed(POST_SETTINGS, body);
    expect(post.faqInBody).toBe(true);
    expect(post.faq).toEqual([{ question: "Is it free?", answer: "No." }]);
  });

  it("comes from the front matter when that lists one", () => {
    const post = parsed(`${POST_SETTINGS}\nfaq:\n  - q: Why?\n    a: Because.`, body);
    expect(post.faqInBody).toBe(false);
    expect(post.faq).toEqual([{ question: "Why?", answer: "Because." }]);
  });
});

describe("a post that is not valid", () => {
  it("is refused with the file and the key", () => {
    expect(() => parsePost("x.md", "no front matter")).toThrow(
      /x\.md: the file must start with a front matter block/,
    );
    expect(() => parsed("description: d\ndate: 2026-12-15")).toThrow(
      /x\.md: front matter "title" is missing/,
    );
    expect(() => parsed(POST_SETTINGS.replace("2026-12-15", "15 Dec"))).toThrow(
      /"date" must be a date/,
    );
    expect(() => parsed(`${POST_SETTINGS}\nslug: Bad Slug`)).toThrow(/slug/);
    expect(() => parsed(`${POST_SETTINGS}\nimage: /a.jpg`)).toThrow(/"imageAlt" is missing/);
    expect(() => parsed(POST_SETTINGS, "")).toThrow(/no text/);
  });

  it("is refused without a description", () => {
    expect(() => parsed("title: A title\ndate: 2026-12-15")).toThrow(
      /x\.md: front matter "description" is missing/,
    );
  });

  it("is refused when its front matter is not a list of settings", () => {
    expect(() => parsed("just text")).toThrow(/x\.md: front matter "title" is missing/);
  });
});
