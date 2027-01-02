import type { BlogFaq } from "@/lib/blog/blog-post";

import type { JsonLd } from "./head";

/** The questions of a page and their answers. */
export const faqLd = (items: BlogFaq[]): JsonLd => ({
  "@type": "FAQPage",
  mainEntity: items.map(({ question, answer }) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: { "@type": "Answer", text: answer },
  })),
});
