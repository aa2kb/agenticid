/**
 * The text of the API reference page in its first HTML . The page itself is drawn in the browser by
 * Scalar, which replaces this block when it starts; crawlers and visitors without scripts read this list: one heading, an
 * introduction and every operation with its method, path and summary, built from the same OpenAPI document Scalar loads.
 */
type Operation = { summary?: string; description?: string; tags?: string[] };
type Document = { info?: { title?: string; description?: string }; paths?: object };

const METHODS = ["get", "put", "post", "delete", "patch"];

const escapeHtml = (text: string): string =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** The group of an operation without a tag: the first word of its path after the version (`/v1/agents/{id}` is "Agents"). */
const group = (path: string): string => {
  const word =
    path
      .split("/")
      .filter(Boolean)
      .find((part) => !/^v\d+$/.test(part)) ?? "other";
  return word.charAt(0).toUpperCase() + word.slice(1).replaceAll("-", " ");
};

export function apiFallbackHtml(document: Document): string {
  const groups = new Map<string, string[]>();
  for (const [path, item] of Object.entries(
    (document.paths ?? {}) as Record<string, Record<string, Operation | undefined>>,
  )) {
    for (const method of METHODS) {
      const operation = item[method];
      if (!operation) continue;
      const tag = operation.tags?.[0] ?? group(path);
      const line = `<li><code>${method.toUpperCase()} ${escapeHtml(path)}</code>${operation.summary ? `: ${escapeHtml(operation.summary)}` : ""}</li>`;
      groups.set(tag, [...(groups.get(tag) ?? []), line]);
    }
  }
  const sections = [...groups]
    .map(
      ([tag, lines]) => `<section><h2>${escapeHtml(tag)}</h2><ul>${lines.join("")}</ul></section>`,
    )
    .join("");
  return `<main class="api-fallback"><h1>AgenticID API reference</h1>
<p>The AgenticID HTTP API: every operation with its request, response and the matching <code>agenticid</code> command. Send requests to <code>https://app.agenticid.cloud</code> with an API key. The interactive reference needs JavaScript; this list shows the same operations. See also the <a href="/docs">guides and command-line reference</a>.</p>${sections}</main>`;
}
