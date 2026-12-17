/**
 * Shared by the design previews' sample data (issue 140): answer a screen's own API reads from memory in the browser, and
 * refuse every change with a plain message. Nothing reaches a server or a database.
 */
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const refuse = () => json({ error: { code: "preview_read_only", message: "This is a design preview with sample data, so nothing is saved." } }, 403);

export const missing = () => json({ error: { code: "not_found", message: "Not part of the preview." } }, 404);

/** Sends `GET <prefix>…` to `answer` and refuses any other method, leaving every other address to the real fetch. Browser only. */
export function intercept(prefix: string, answer: (path: string[], params: URLSearchParams) => Response): void {
  if (typeof window === "undefined") return;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, window.location.origin);
    if (url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`)) return original(input, init);
    if ((init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase() !== "GET") return refuse();
    const path = url.pathname.slice(prefix.length).split("/").filter(Boolean).map(decodeURIComponent);
    return answer(path, url.searchParams);
  };
}
