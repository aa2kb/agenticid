import { isRecord } from "../is-record";
import type { BlogFaq } from "./blog-post";
import type { FrontMatter } from "./read-front-matter";
import { requiredText } from "./required-text";

/** One question and answer, written as `question`/`answer` or as `q`/`a`. */
function faqEntry(file: string, item: unknown, position: number): BlogFaq {
  const entry = isRecord(item) ? item : {};
  const question = requiredText({ file, data: { q: entry.question ?? entry.q } }, "q");
  const answer = requiredText({ file, data: { a: entry.answer ?? entry.a } }, "a");
  if (!question || !answer) {
    throw new Error(`${file}: faq entry ${position} needs a question and an answer`);
  }
  return { question, answer };
}

/** The questions and answers listed in a post's front matter. Throws when one of them is not complete. */
export function listedFaq({ file, data }: FrontMatter): BlogFaq[] {
  const items: unknown[] = Array.isArray(data.faq) ? data.faq : [];
  return items.map((item, index) => faqEntry(file, item, index + 1));
}
