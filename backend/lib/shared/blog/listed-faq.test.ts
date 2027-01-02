import { expect, it } from "vitest";

import type { BlogFaq } from "./blog-post";
import { listedFaq } from "./listed-faq";

const listed = (faq: unknown): BlogFaq[] => listedFaq({ file: "x.md", data: { faq } });

it("reads entries with long or short names", () => {
  expect(
    listed([
      { question: "Free?", answer: "No." },
      { q: "Why?", a: "Because." },
    ]),
  ).toEqual([
    { question: "Free?", answer: "No." },
    { question: "Why?", answer: "Because." },
  ]);
});

it("is empty when there is no list", () => {
  expect(listed(null)).toEqual([]);
  expect(listed("text")).toEqual([]);
});

it("refuses an entry without a question or an answer", () => {
  expect(() => listed([{ answer: "No." }])).toThrow('x.md: front matter "q" is missing');
  expect(() => listed(["Free?"])).toThrow('x.md: front matter "q" is missing');
  expect(() => listed([{ question: "Free?" }])).toThrow('x.md: front matter "a" is missing');
  expect(() => listed([{ q: "Free?", a: " " }])).toThrow(
    "x.md: faq entry 1 needs a question and an answer",
  );
});
