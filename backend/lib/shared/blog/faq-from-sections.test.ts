import { expect, it } from "vitest";

import type { BlogFaq } from "./blog-post";
import { faqFromSections } from "./faq-from-sections";
import { splitPost } from "./split-post";

const faqOf = (body: string): BlogFaq[] => faqFromSections(splitPost(body).sections);

it("reads the first paragraph of each answer as plain text", () => {
  const body =
    "Intro text.\n\n## One\n\nFirst [link](https://x.test).\n\n## Frequently asked questions\n\n### Does it work?\n\nYes, [really](https://x.test).\n\nExtra line.\n\n### Is it free?\n\nNo.\n\nReady to try it?";
  expect(faqOf(body)).toEqual([
    { question: "Does it work?", answer: "Yes, really." },
    { question: "Is it free?", answer: "No." },
  ]);
});

it("keeps underscores in code and inside words, and drops emphasis", () => {
  const faq =
    "## FAQ\n\n### What does `version_conflict` mean?\n\nThe write lost: send `version_required` again with **the new** _version_. Use `tk_abc123` or tk_abc123, and ``a `b` c``.";
  expect(faqOf(faq)).toEqual([
    {
      question: "What does version_conflict mean?",
      answer:
        "The write lost: send version_required again with the new version. Use tk_abc123 or tk_abc123, and a `b` c.",
    },
  ]);
});

it("leaves out a question without an answer", () => {
  expect(faqOf("## FAQ\n\n### One?\n\n### Two?\n\nYes.")).toEqual([
    { question: "Two?", answer: "Yes." },
  ]);
});

it("is empty without the section", () => {
  expect(faqOf("## A\n\nx")).toEqual([]);
});
