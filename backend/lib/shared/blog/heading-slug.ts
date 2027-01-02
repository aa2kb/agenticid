/** The address of a heading: its words in lower case, joined by dashes. */
export const headingSlug = (title: string): string =>
  title
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "") || "section";
