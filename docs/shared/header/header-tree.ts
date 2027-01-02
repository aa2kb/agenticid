import { API_REFERENCE_PATH, CLI_PATH, CONSOLE_URL, DOCS_PATH } from "./addresses.ts";

/** One HTML element with its attributes, named as in HTML. */
export type HeaderElement = {
  tag: string;
  attributes: Readonly<Record<string, string | true>>;
  children: readonly (HeaderElement | string)[];
};

type Attributes = HeaderElement["attributes"];
type Children = HeaderElement["children"];

const sections = [
  { id: "guides", label: "Guides", href: DOCS_PATH },
  { id: "cli", label: "CLI Reference", href: CLI_PATH },
  { id: "api", label: "API Reference", href: API_REFERENCE_PATH },
];

const element = (tag: string, attributes: Attributes, children: Children = []): HeaderElement => ({
  tag,
  attributes,
  children,
});

const linkTo = (className: string, href: string, label: string): HeaderElement =>
  element("a", { class: className, href }, [label]);

const linkSections = (className: string): Children =>
  sections.map(({ id, label, href }) =>
    element("a", { class: className, "data-section": id, href }, [label]),
  );

function drawIcon(className: string, path: string): HeaderElement {
  const size = { width: "20", height: "20", viewBox: "0 0 24 24" };
  const line = { stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round" };
  const attributes = { class: className, ...size, fill: "none", ...line, "aria-hidden": "true" };
  return element("svg", attributes, [element("path", { d: path })]);
}

const brand = element("a", { class: "agid-brand", href: "/", "aria-label": "AgenticID home" }, [
  element("img", {
    src: "/agenticid-horizontal.svg",
    alt: "AgenticID",
    width: "130",
    height: "32",
  }),
  element("span", { class: "agid-tag" }, ["Docs"]),
]);

const burgerAttributes = {
  class: "agid-burger",
  id: "agid-burger",
  type: "button",
  "aria-expanded": "false",
  "aria-controls": "agid-menu",
};
const burger = element("button", burgerAttributes, [
  drawIcon("agid-open", "M4 7h16M4 12h16M4 17h16"),
  drawIcon("agid-close", "M6 6l12 12M18 6L6 18"),
  element("span", { class: "agid-burger-label" }, ["Site menu"]),
]);

const topRow = element("div", { class: "agid-bar" }, [
  brand,
  element(
    "nav",
    { class: "agid-nav", "aria-label": "Documentation sections" },
    linkSections("agid-link"),
  ),
  element("div", { class: "agid-actions" }, [
    linkTo("agid-link agid-product", "/", "Product"),
    linkTo("agid-console", CONSOLE_URL, "Console"),
  ]),
  burger,
]);

const menuAttributes = {
  class: "agid-menu",
  id: "agid-menu",
  "aria-label": "Site menu",
  hidden: true,
} as const;
const menu = element("nav", menuAttributes, [
  ...linkSections("agid-menu-link"),
  linkTo("agid-menu-link", "/", "Product"),
  linkTo("agid-menu-link", CONSOLE_URL, "Console"),
]);

/** The markup of the shared docs header: the logo, the sections, the console link and the phone menu. */
export const HEADER_TREE: HeaderElement = element(
  "header",
  { class: "agid-header", id: "agid-header" },
  [topRow, menu],
);
