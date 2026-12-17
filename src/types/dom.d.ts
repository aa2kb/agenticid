/**
 * The Workers types declare HTMLRewriter's `Element.append(content)`, which hides the DOM's `append(...nodes)` in
 * browser code (the laptop scene appends its canvas, and installed files are never edited).
 */
interface Element {
  append(...nodes: (Node | string)[]): void;
}
