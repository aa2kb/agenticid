/** What the blog knows about one post. */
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
