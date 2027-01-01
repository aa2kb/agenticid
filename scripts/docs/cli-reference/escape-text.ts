const escapePart = (text: string): string =>
  text
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("{", "&#123;")
    .replaceAll("}", "&#125;");

/** MDX would read `<slug>` or `{x}` as code: escapes them outside of inline code. */
export const escapeText = (text: string): string =>
  text
    .split(/(`[^`]*`)/g)
    .map((part) => (/^`[^`]*`$/.test(part) ? part : escapePart(part)))
    .join("");
