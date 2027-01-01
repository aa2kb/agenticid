import { describe, expect, it } from "vitest";

import { faqFromSections, headingSlug, splitPost } from "./sections";

const body =
  "Intro text.\n\n## One\n\nFirst [link](https://x.test).\n\n### Sub\n\nMore.\n\n```\n## not a heading\n```\n\n## Frequently asked questions\n\n### Does it work?\n\nYes, [really](https://x.test).\n\nExtra line.\n\n### Is it free?\n\nNo.\n\nReady to try it?";

describe("splitPost", () => {
  it("splits at ## headings and keeps the intro", () => {
    const { intro, sections } = splitPost(body);
    expect(intro).toBe("Intro text.");
    expect(sections.map((s) => s.title)).toEqual(["One", "Frequently asked questions"]);
    expect(sections[0]!.body).toContain("## not a heading");
    expect(sections[0]!.minutes).toBe(1);
  });
  it("gives repeated titles different slugs", () => {
    expect(splitPost("## A\n\nx\n\n## A\n\ny").sections.map((s) => s.slug)).toEqual(["a", "a-2"]);
  });
  it("makes slugs from titles", () => {
    expect(headingSlug("1. Send it, now!")).toBe("1-send-it-now");
  });
});

describe("faqFromSections", () => {
  it("reads the first paragraph of each answer as plain text", () => {
    expect(faqFromSections(splitPost(body).sections)).toEqual([
      { question: "Does it work?", answer: "Yes, really." },
      { question: "Is it free?", answer: "No." },
    ]);
  });
  it("keeps underscores in code and inside words, and drops emphasis", () => {
    const faq =
      "## FAQ\n\n### What does `version_conflict` mean?\n\nThe write lost: send `version_required` again with **the new** _version_. Use `tk_abc123` or tk_abc123, and ``a `b` c``.";
    expect(faqFromSections(splitPost(faq).sections)).toEqual([
      {
        question: "What does version_conflict mean?",
        answer:
          "The write lost: send version_required again with the new version. Use tk_abc123 or tk_abc123, and a `b` c.",
      },
    ]);
  });
  it("is empty without the section", () => {
    expect(faqFromSections(splitPost("## A\n\nx").sections)).toEqual([]);
  });
});
