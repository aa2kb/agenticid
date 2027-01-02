const ELEMENTS: ReadonlySet<string> = new Set([
  "svg",
  "g",
  "path",
  "circle",
  "ellipse",
  "line",
  "rect",
  "polygon",
  "polyline",
  "title",
  "desc",
  "defs",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
]);
const TAG = /<\/?([a-zA-Z]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"<>]*"|'[^'<>]*'))*)\s*\/?>/g;
const ACTIVE_ATTRIBUTE =
  /\s(?:on\w+|style|[\w:-]*href|src|xml:base)\s*=|[&\\]|url\s*\(\s*(?!#[\w.-]+\))/i;

/**
 * Whether an SVG only draws. Keep it passive even outside a browser image element: no foreign content, links, CSS or
 * external resources.
 */
export function isStaticSvg(bytes: Uint8Array): boolean {
  const source = new TextDecoder()
    .decode(bytes)
    .trim()
    .replace(/^<\?xml[^?]*\?>\s*/i, "");
  if (!/^<svg[\s>]/.test(source) || !/(?:<\/svg>|\/>)$/.test(source)) return false;
  // Take every harmless tag out; anything left that looks like markup was not one.
  const rest = source.replaceAll(TAG, (tag, element: string, attributes: string) =>
    ELEMENTS.has(element) && !ACTIVE_ATTRIBUTE.test(attributes) ? "" : tag,
  );
  return !/[<>&]/.test(rest);
}
