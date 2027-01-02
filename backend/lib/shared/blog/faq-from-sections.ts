import type { BlogFaq } from "./blog-post";
import { plainText } from "./plain-text";
import type { PostSection } from "./split-post";

const FAQ_TITLE = /^(?:faq|frequently asked questions)$/i;

function faqEntry(chunk: string): BlogFaq {
  const [question = "", ...rest] = chunk.split(/\r?\n/);
  const [answer = ""] = rest
    .join("\n")
    .trim()
    .split(/\n\s*\n/);
  return { question: plainText(question), answer: plainText(answer) };
}

/** Questions and answers from a body section titled "FAQ" or "Frequently asked questions": each `### question` and the paragraph after it, as plain text. */
export function faqFromSections(sections: readonly PostSection[]): BlogFaq[] {
  const body = sections.find((section) => FAQ_TITLE.test(section.title))?.body ?? "";
  const [, ...chunks] = body.split(/^###\s+/m);
  return chunks.map((chunk) => faqEntry(chunk)).filter((entry) => entry.answer);
}
