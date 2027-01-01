/** Splits a post's Markdown at its `## ` headings, which its FAQ is read from (posts.ts). */
import type { BlogFaq } from "./posts";

export type PostSection = { slug: string; title: string; minutes: number; body: string };
export type PostParts = { intro: string; sections: PostSection[] };

const WORDS_PER_MINUTE = 220;
const readMinutes = (text: string): number =>
  Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / WORDS_PER_MINUTE));

export const headingSlug = (title: string): string =>
  title
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "") || "section";

/** The text before the first `## ` heading, and one section per `## ` heading (a `#` inside the body counts as one too). Code fences are left alone. */
export function splitPost(body: string): PostParts {
  const intro: string[] = [];
  const raw: { title: string; lines: string[] }[] = [];
  let fence = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const heading = fence ? null : /^#{1,2}\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) raw.push({ title: heading[1]!.trim(), lines: [] });
    else (raw.length > 0 ? raw[raw.length - 1]!.lines : intro).push(line);
  }
  const used = new Set<string>();
  const sections = raw.map((section) => {
    let slug = headingSlug(section.title);
    for (let n = 2; used.has(slug); n += 1) slug = `${headingSlug(section.title)}-${n}`;
    used.add(slug);
    const text = section.lines.join("\n").trim();
    return { slug, title: section.title, minutes: readMinutes(text), body: text };
  });
  return { intro: intro.join("\n").trim(), sections };
}

/** Markdown as plain text. Code spans keep their text exactly (`version_conflict` stays `version_conflict`), and an underscore inside a word is not emphasis. */
const plain = (markdown: string): string => {
  const code: string[] = [];
  return markdown
    .replaceAll(
      /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g,
      (_, _ticks: string, text: string) => `\u0000${code.push(text.trim()) - 1}\u0000`,
    )
    .replaceAll(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replaceAll(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replaceAll("*", "")
    .replaceAll(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "")
    .replaceAll(/\s+/g, " ")
    .trim()
    // oxlint-disable-next-line no-control-regex -- the NUL marks are this function's own placeholders for code
    .replaceAll(/\u0000(\d+)\u0000/g, (_, n: string) => code[Number(n)]!);
};

/** Questions and answers from a body section titled "FAQ" or "Frequently asked questions": each `### question` and the paragraph after it, as plain text. */
export function faqFromSections(sections: PostSection[]): BlogFaq[] {
  const section = sections.find((s) => /^(?:faq|frequently asked questions)$/i.test(s.title));
  if (!section) return [];
  const items: BlogFaq[] = [];
  for (const chunk of section.body.split(/^###\s+/m).slice(1)) {
    const [question, ...rest] = chunk.split(/\r?\n/);
    const answer = plain(
      rest
        .join("\n")
        .trim()
        .split(/\n\s*\n/)[0] ?? "",
    );
    if (question?.trim() && answer) items.push({ question: plain(question), answer });
  }
  return items;
}
