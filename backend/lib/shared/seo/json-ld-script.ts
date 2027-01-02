import type { Head, JsonLd } from "./head";

const SCHEMA = "https://schema.org";

/** JSON-LD for a script tag: `<` is escaped so no text inside can close the tag. */
export const jsonLdScript = (data: JsonLd | JsonLd[]): Head["script"][number] => ({
  type: "application/ld+json",
  innerHTML: JSON.stringify(
    Array.isArray(data) ? { "@context": SCHEMA, "@graph": data } : { "@context": SCHEMA, ...data },
  ).replaceAll("<", String.raw`\u003c`),
});
