import type { BlogPost } from "./blog-post";
import { faqFromSections } from "./faq-from-sections";
import { listedFaq } from "./listed-faq";
import { optionalText } from "./optional-text";
import { postImage } from "./post-image";
import { postKeywords } from "./post-keywords";
import { postSlug } from "./post-slug";
import { readDay } from "./read-day";
import { readFrontMatter } from "./read-front-matter";
import type { FrontMatter } from "./read-front-matter";
import { readMinutes } from "./read-minutes";
import { requiredText } from "./required-text";
import { splitPost } from "./split-post";
import { withoutTitle } from "./without-title";

type Heading = Pick<BlogPost, "slug" | "title" | "date" | "updated">;
type Faq = Pick<BlogPost, "faq" | "faqInBody">;
type Details = Pick<BlogPost, "seoTitle" | "description" | "category" | "author" | "draft">;

function postHeading(front: FrontMatter): Heading {
  const slug = postSlug(front);
  const title = requiredText(front, "title");
  const date = readDay(front, "date", requiredText);
  return { slug, title, date, updated: readDay(front, "updated", optionalText) || date };
}

/** The FAQ in the front matter goes before the post's own FAQ section. */
function postFaq(front: FrontMatter, body: string): Faq {
  const listed = listedFaq(front);
  if (listed.length > 0) return { faq: listed, faqInBody: false };
  const faq = faqFromSections(splitPost(body).sections);
  return { faq, faqInBody: faq.length > 0 };
}

const postDetails = (front: FrontMatter, title: string): Details => ({
  seoTitle: optionalText(front, "seoTitle") || title,
  description: requiredText(front, "description"),
  category: (optionalText(front, "category") || "Blog").toUpperCase(),
  author: optionalText(front, "author") || "AgenticID",
  draft: front.data.draft === true,
});

/** Reads one post from its file name and content. Throws an error naming the file when the front matter is not valid. */
export function parsePost(file: string, raw: string): BlogPost {
  const { front, body: text } = readFrontMatter(file, raw);
  const heading = postHeading(front);
  const body = withoutTitle(text, heading.title);
  if (!body) throw new Error(`${file}: the post has no text`);
  return {
    ...heading,
    body,
    readMinutes: readMinutes(body),
    keywords: postKeywords(front),
    image: postImage(front),
    ...postFaq(front, body),
    ...postDetails(front, heading.title),
  };
}
