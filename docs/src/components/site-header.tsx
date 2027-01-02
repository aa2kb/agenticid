import { createElement } from "react";
import type { ReactElement } from "react";

import { HEADER_TREE } from "../../shared/header/header-tree";
import type { HeaderElement } from "../../shared/header/header-tree";
import { HEADER_JS } from "../../shared/site-header";

/** The attributes that React names differently from HTML. */
const REACT_NAMES: ReadonlyMap<string, string> = new Map([
  ["class", "className"],
  ["stroke-width", "strokeWidth"],
  ["stroke-linecap", "strokeLinecap"],
]);

/** Draws one header element. Its script may change attributes before React starts, which is not an error. */
function renderElement({ tag, attributes, children }: HeaderElement): ReactElement {
  const props: Record<string, string | boolean> = { suppressHydrationWarning: true };
  for (const [name, value] of Object.entries(attributes)) {
    props[REACT_NAMES.get(name) ?? name] = value;
  }
  const content = children.map((child) =>
    typeof child === "string" ? child : renderElement(child),
  );
  return createElement(tag, props, ...content);
}

/** The same header as the API reference page (shared/site-header.ts). */
export function SiteHeader(): ReactElement {
  return (
    <div style={{ display: "contents" }}>
      {renderElement(HEADER_TREE)}
      <script>{HEADER_JS}</script>
    </div>
  );
}
