/** Front matter with every setting a blog post needs. */
export const POST_SETTINGS =
  "title: Giving an agent an inbox\ndescription: How an agent gets its own email address.\ndate: 2026-12-15";

/** The content of a blog post's file, from its front matter and its Markdown. */
export const blogPostFile = (front: string, body = "Some text about agents.\n"): string =>
  `---\n${front}\n---\n\n${body}`;
