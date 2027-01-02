import { headingSlug } from "./heading-slug";
import { readMinutes } from "./read-minutes";

export type PostSection = { slug: string; title: string; minutes: number; body: string };
export type PostParts = { intro: string; sections: PostSection[] };

type RawSection = { title: string; lines: string[] };

const FENCE = /^\s*(?:```|~~~)/;
const HEADING = /^#{1,2}\s+(?<title>.+?)\s*#*\s*$/;

function splitLines(body: string): { intro: string[]; sections: RawSection[] } {
  const intro: string[] = [];
  const sections: RawSection[] = [];
  let inFence = false;
  for (const line of body.split(/\r?\n/)) {
    if (FENCE.test(line)) inFence = !inFence;
    const title = inFence ? undefined : HEADING.exec(line)?.groups?.title;
    if (title === undefined) (sections.at(-1)?.lines ?? intro).push(line);
    else sections.push({ title: title.trim(), lines: [] });
  }
  return { intro, sections };
}

/** The address of a heading, with a number when an earlier heading has the same one. */
function freeSlug(title: string, used: ReadonlySet<string>): string {
  const base = headingSlug(title);
  let slug = base;
  for (let count = 2; used.has(slug); count += 1) slug = `${base}-${count}`;
  return slug;
}

/** The text before the first `## ` heading, and one section per `## ` heading (a `#` inside the body counts as one too). Code fences are left alone. */
export function splitPost(body: string): PostParts {
  const { intro, sections } = splitLines(body);
  const used = new Set<string>();
  const parts = sections.map(({ title, lines }) => {
    const slug = freeSlug(title, used);
    used.add(slug);
    const text = lines.join("\n").trim();
    return { slug, title, minutes: readMinutes(text), body: text };
  });
  return { intro: intro.join("\n").trim(), sections: parts };
}
