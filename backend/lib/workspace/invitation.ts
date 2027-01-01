import type { publicBrand } from "./branding";

const escape = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** Only template mail is themed. Guest input remains escaped plain text, including any links in the notes. */
export function invitationHtml(
  brand: Awaited<ReturnType<typeof publicBrand>>,
  text: string,
  link: string,
): string {
  const { publicHeader, headerBackground, headerText, accent, logoUrl } = brand;
  const logo = logoUrl ? `<img alt="" height="32" src="${escape(logoUrl)}">` : "";
  const heading = publicHeader
    ? `<div style="background-color:${headerBackground};color:${headerText};padding:16px">${logo} Calendar</div>`
    : "";
  const escaped = escape(text).replaceAll("\n", "<br>");
  const target = escape(link);
  const body = escaped.replace(
    target,
    () => `<a style="color:${accent}" href="${target}">Respond to invitation</a>`,
  );
  return `<div style="border-top:4px solid ${accent}">${heading}<p>${body}</p></div>`;
}
