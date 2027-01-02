/** Where the built API reference page takes its text list of operations (scripts/docs/build.mjs). */
const API_FALLBACK_MARKER = "<!--api-fallback-->";

async function withOperations(html: string): Promise<string> {
  const { apiDocument } = await import("../api/api-document");
  const { apiFallbackHtml } = await import("@/lib/seo/api-fallback");
  return html.replace(API_FALLBACK_MARKER, () => apiFallbackHtml(apiDocument()));
}

/**
 * The API reference page. It is drawn in the browser; its first HTML carries the list of operations as text for crawlers
 * (backend/lib/shared/seo/api-fallback.ts).
 */
export async function referencePage(answer: Response, method: string): Promise<Response> {
  const { status, statusText } = answer;
  const headers = new Headers(answer.headers);
  const html = await answer.text();
  const isOpen = html.includes(API_FALLBACK_MARKER);
  if (isOpen) headers.delete("content-length");
  const page = isOpen && method !== "HEAD" ? await withOperations(html) : html;
  return new Response(method === "HEAD" ? null : page, { status, statusText, headers });
}
