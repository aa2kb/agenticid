import { addresses } from "../addresses.ts";
import { description } from "./description.ts";
import { structuredData } from "./structured-data.ts";

const url = `${addresses.product}${addresses.apiReference}`;

/** The search and sharing tags of the API reference, the same set the Fumadocs pages carry. */
export function seoTags(title: string): string {
  return `  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="AgenticID">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${addresses.product}/og/agenticid.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="AgenticID: a work identity for every AI agent">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  <meta name="twitter:image" content="${addresses.product}/og/agenticid.png">
  <script type="application/ld+json">${structuredData(url)}</script>
`;
}
