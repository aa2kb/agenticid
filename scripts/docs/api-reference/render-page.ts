import { HEADER_BLOCK } from "../../../docs/shared/site-header.ts";
import { addresses } from "../addresses.ts";
import { description } from "./description.ts";

type Page = { body: string; tags: string; title: string };

/** One HTML page under the shared docs header. */
export const renderPage = ({ body, tags, title }: Page): string => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
${tags}  <link rel="icon" href="${addresses.product}/favicon.ico">
  <link rel="stylesheet" href="/docs/api-reference/assets/site.css">
</head>
<body>
${HEADER_BLOCK}
${body}
</body>
</html>
`;
