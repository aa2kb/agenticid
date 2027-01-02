/**
 * The text of the API reference page in its first HTML. The page itself is drawn in the browser by
 * Scalar, which replaces this block when it starts; crawlers and visitors without scripts read this list: one heading, an
 * introduction and every operation with its method, path and summary, built from the same OpenAPI document Scalar loads.
 */
const METHODS = ["get", "put", "post", "delete", "patch"] as const;

type Operation = { summary?: string | undefined; tags?: string[] | undefined };
type PathItem = Partial<Record<(typeof METHODS)[number], Operation>>;
type Document = { paths?: Readonly<Record<string, PathItem>> };
type Line = { tag: string; html: string };

const escapeHtml = (text: string): string =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** The group of an operation without a tag: the first word of its path after the version (`/v1/agents/{id}` is "Agents"). */
function groupOf(path: string): string {
  const words = path.split("/").filter(Boolean);
  const word = words.find((part) => !/^v\d+$/.test(part)) ?? "other";
  return word.charAt(0).toUpperCase() + word.slice(1).replaceAll("-", " ");
}

/** One list item for each operation of a path. */
const pathLines = ([path, item]: [string, PathItem]): Line[] =>
  METHODS.flatMap((method) => {
    const operation = item[method];
    if (!operation) return [];
    const summary = operation.summary ? `: ${escapeHtml(operation.summary)}` : "";
    const html = `<li><code>${method.toUpperCase()} ${escapeHtml(path)}</code>${summary}</li>`;
    return [{ tag: operation.tags?.[0] ?? groupOf(path), html }];
  });

/** The list as HTML, with a section for each group of operations in the order of the document. */
export function apiFallbackHtml(document: Document): string {
  const groups = new Map<string, string>();
  for (const entry of Object.entries(document.paths ?? {})) {
    for (const { tag, html } of pathLines(entry)) groups.set(tag, (groups.get(tag) ?? "") + html);
  }
  const sections = [...groups]
    .map(([tag, items]) => `<section><h2>${escapeHtml(tag)}</h2><ul>${items}</ul></section>`)
    .join("");
  return `<main class="api-fallback"><h1>AgenticID API reference</h1>
<p>The AgenticID HTTP API: every operation with its request, response and the matching <code>agenticid</code> command. Send requests to <code>https://app.agenticid.cloud</code> with an API key. The interactive reference needs JavaScript; this list shows the same operations. See also the <a href="/docs">guides and command-line reference</a>.</p>${sections}</main>`;
}
