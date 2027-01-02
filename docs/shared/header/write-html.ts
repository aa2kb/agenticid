import type { HeaderElement } from "./header-tree.ts";

/** Elements without children and without an end tag. */
const VOID_TAGS: ReadonlySet<string> = new Set(["img"]);

function writeAttributes(attributes: HeaderElement["attributes"]): string {
  return Object.entries(attributes)
    .map(([name, value]) => (value === true ? ` ${name}` : ` ${name}="${value}"`))
    .join("");
}

/** Writes an element as HTML. The header is fixed text without characters that need escaping. */
export function writeHtml({ tag, attributes, children }: HeaderElement): string {
  const start = `<${tag}${writeAttributes(attributes)}>`;
  if (VOID_TAGS.has(tag)) return start;
  const content = children.map((child) => (typeof child === "string" ? child : writeHtml(child)));
  return `${start}${content.join("")}</${tag}>`;
}
