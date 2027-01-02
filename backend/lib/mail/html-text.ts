import { decodeHTML } from "entities";

import { logFailure } from "../log-failure";

/** Elements whose content is not part of the message. */
const HIDDEN: ReadonlySet<string> = new Set([
  "head",
  "iframe",
  "noembed",
  "noframes",
  "noscript",
  "script",
  "style",
  "template",
  "title",
]);
const BLOCKS: ReadonlySet<string> = new Set([
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "li",
  "p",
  "tr",
]);
const CELLS: ReadonlySet<string> = new Set(["td", "th"]);
/** Marks a wanted line break, so the source's own line breaks can be folded into spaces. */
const BREAK = "\u0001";
const MAX_HTML_CHARS = 2_000_000;

/**
 * The visible words of an HTML mail body, for the reading pane and the list snippet. The result is plain text and is
 * only ever shown as text: sender HTML is never rendered (docs/inbound-mail.md).
 */
export async function htmlToText(html: string): Promise<string> {
  try {
    const stripped = new HTMLRewriter()
      .on("*", {
        element(element) {
          const tag = element.tagName;
          if (HIDDEN.has(tag)) {
            element.remove();
            return;
          }
          if (tag === "br" || BLOCKS.has(tag)) element.before(BREAK);
          if (BLOCKS.has(tag)) element.after(BREAK);
          if (CELLS.has(tag)) element.after(" ");
          element.removeAndKeepContent();
        },
      })
      .onDocument({
        comments(comment) {
          comment.remove();
        },
      })
      .transform(new Response(html.slice(0, MAX_HTML_CHARS).replaceAll(BREAK, "")));
    const marked = await stripped.text();
    const source = marked
      .replace(/^\s*<!doctype[^>]*>/i, "")
      .replaceAll(/\s+/g, " ")
      .replaceAll(BREAK, "\n");
    return decodeHTML(source)
      .replaceAll(/[^\S\n]+/g, " ")
      .replaceAll(/ ?\n ?/g, "\n")
      .replaceAll(/\n{3,}/g, "\n\n")
      .trim();
  } catch (error) {
    logFailure("HTML mail could not be read")(error);
    return "";
  }
}
