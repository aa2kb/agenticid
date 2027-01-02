const PAGE =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page not found | AgenticID</title><meta name="robots" content="noindex, nofollow"></head><body><h1>Page not found</h1><p><a href="/">Go to AgenticID</a></p></body></html>';

/** A plain 404 for a retired /app address the page router would otherwise redirect. */
export const retiredNotFound = (method: string): Response =>
  new Response(method === "HEAD" ? null : PAGE, {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
