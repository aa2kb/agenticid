import { expect, it } from "vitest";

import { splitPost } from "./split-post";

const body =
  "Intro text.\n\n## One\n\nFirst [link](https://x.test).\n\n### Sub\n\nMore.\n\n```\n## not a heading\n```\n\n## Frequently asked questions\n\n### Does it work?\n\nYes.";

it("splits at ## headings and keeps the intro", () => {
  const { intro, sections } = splitPost(body);
  expect(intro).toBe("Intro text.");
  expect(sections.map((section) => section.title)).toEqual(["One", "Frequently asked questions"]);
  expect(sections[0]!.body).toContain("## not a heading");
  expect(sections[0]!.minutes).toBe(1);
});

it("gives repeated titles different slugs", () => {
  const { sections } = splitPost("## A\n\nx\n\n## A\n\ny");
  expect(sections.map((section) => section.slug)).toEqual(["a", "a-2"]);
});
