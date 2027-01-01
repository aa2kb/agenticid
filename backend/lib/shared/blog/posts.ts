/**
 * The blog's posts . Each post is one Markdown file in `backend/lib/shared/blog/posts/` with YAML front matter;
 * the files are read at build time, so the pages, the sitemap and the RSS feed all come from the same list.
 */
import { parse } from "yaml";

import { faqFromSections, splitPost } from "./sections";

export type BlogFaq = { question: string; answer: string };
export type BlogImage = {
  src: string;
  alt: string;
  credit?: string | undefined;
  creditUrl?: string | undefined;
};

export type BlogPost = {
  slug: string;
  /** The H1 of the post. */
  title: string;
  /** The `<title>` of the page when it differs from the H1 (front matter `seoTitle`); otherwise the title. */
  seoTitle: string;
  description: string;
  /** Publication and last change dates, `YYYY-MM-DD`. */
  date: string;
  updated: string;
  keywords: string[];
  category: string;
  author: string;
  image?: BlogImage | undefined;
  readMinutes: number;
  /** The post's Markdown, without front matter and without a leading `# <title>` line. */
  body: string;
  faq: BlogFaq[];
  /** The post's own "Frequently asked questions" section is shown with the body, so the layout doesn't add the FAQ again. */
  faqInBody: boolean;
  /** Front matter `draft: true`: the post is written but not published. */
  draft: boolean;
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const FRONT_MATTER = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n([\s\S]*))?$/;

function text(file: string, data: Record<string, unknown>, key: string, required = true): string {
  const value = data[key];
  if (value === undefined || value === null || value === "") {
    if (required) throw new Error(`${file}: front matter "${key}" is missing`);
    return "";
  }
  if (typeof value !== "string") throw new Error(`${file}: front matter "${key}" must be text`);
  return value.trim();
}

function day(file: string, data: Record<string, unknown>, key: string, required: boolean): string {
  const raw = data[key];
  const value =
    raw instanceof Date ? raw.toISOString().slice(0, 10) : text(file, data, key, required);
  if (value && (!DAY.test(value) || Number.isNaN(Date.parse(value)))) {
    throw new Error(`${file}: front matter "${key}" must be a date like 2026-12-15`);
  }
  return value;
}

/** Reads one post from its file name and content. Throws an error naming the file when the front matter is not valid. */
export function parsePost(file: string, raw: string): BlogPost {
  const match = FRONT_MATTER.exec(raw);
  if (!match) {
    throw new Error(`${file}: the file must start with a front matter block between --- lines`);
  }
  const data = (parse(match[1]!) ?? {}) as Record<string, unknown>;
  const fromName = file
    .replace(/^.*\//, "")
    .replace(/\.md$/, "")
    .replace(/^\d{4}-\d{2}-\d{2}-/, "");
  const slug = text(file, data, "slug", false) || fromName;
  if (!SLUG.test(slug)) {
    throw new Error(`${file}: the slug "${slug}" must be lower-case words joined by dashes`);
  }
  const title = text(file, data, "title");
  const date = day(file, data, "date", true);
  const updated = day(file, data, "updated", false) || date;
  let body = (match[2] ?? "").trim();
  // The page already shows the title as its one H1: a first "# Title" line would repeat it.
  const first = /^#\s+(.+)\r?\n/.exec(`${body}\n`);
  if (first && first[1]!.trim() === title) body = body.slice(first[0].length).trim();
  if (!body) throw new Error(`${file}: the post has no text`);
  const keywordData = data.keywords ?? data.keyword;
  const keywords = Array.isArray(keywordData)
    ? keywordData.map(String)
    : String(keywordData ?? "")
        .split(",")
        .map((k) => k.trim());
  const image = data.image
    ? {
        src: text(
          file,
          {
            image:
              typeof data.image === "string"
                ? data.image
                : (data.image as Record<string, unknown>).src,
          },
          "image",
        ),
        alt: text(file, data, "imageAlt"),
        credit: text(file, data, "imageCredit", false) || undefined,
        creditUrl: text(file, data, "imageCreditUrl", false) || undefined,
      }
    : undefined;
  const faq = (Array.isArray(data.faq) ? data.faq : []).map((item, index) => {
    const entry = item as Record<string, unknown>;
    const question = text(file, { q: entry.question ?? entry.q }, "q");
    const answer = text(file, { a: entry.answer ?? entry.a }, "a");
    if (!question || !answer) {
      throw new Error(`${file}: faq entry ${index + 1} needs a question and an answer`);
    }
    return { question, answer };
  });
  const bodyFaq = faqFromSections(splitPost(body).sections);
  return {
    slug,
    title,
    seoTitle: text(file, data, "seoTitle", false) || title,
    description: text(file, data, "description"),
    date,
    updated,
    keywords: keywords.filter(Boolean),
    category: (text(file, data, "category", false) || "Blog").toUpperCase(),
    author: text(file, data, "author", false) || "AgenticID",
    image,
    readMinutes: Math.max(1, Math.round(body.split(/\s+/).length / 220)),
    body,
    faq: faq.length > 0 ? faq : bodyFaq,
    faqInBody: faq.length === 0 && bodyFaq.length > 0,
    draft: data.draft === true,
  };
}

/** The published posts, newest first. */
export function parsePosts(files: Record<string, string>): BlogPost[] {
  const posts = Object.entries(files).map(([file, raw]) => parsePost(file, raw));
  const seen = new Set<string>();
  for (const post of posts) {
    if (seen.has(post.slug)) throw new Error(`Two blog posts have the slug "${post.slug}"`);
    seen.add(post.slug);
  }
  return posts
    .filter((post) => !post.draft)
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

const files = import.meta.glob("./posts/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

export const posts: BlogPost[] = parsePosts(files);

export const findPost = (slug: string): BlogPost | undefined =>
  posts.find((post) => post.slug === slug);
