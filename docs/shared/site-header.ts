// The one shared, branded header of the developer docs (docs/features/developer-docs.md). The Fumadocs site
// (src/components/site-header.tsx) and the Scalar API reference page (scripts/docs/api-reference/render-page.ts) both render exactly this markup, style and
// script, so the logo, the top-level navigation and the mobile menu are identical on every page, nested pages and direct
// links included. Only the active section differs: the script reads it from the address (Guides, CLI Reference, API
// Reference) and follows in-page navigations. Content and sidebars below the header are free to differ per section.

import { API_REFERENCE_PATH, CLI_PATH } from "./header/addresses.ts";
import { HEADER_TREE } from "./header/header-tree.ts";
import { writeHtml } from "./header/write-html.ts";

const HEADER_HEIGHT = 56;

/** The markup, for pages that are not built with React. */
export const HEADER_HTML = writeHtml(HEADER_TREE);

/** The style, for light and dark and for phones. */
export const HEADER_CSS = `
:root { --agid-h: ${HEADER_HEIGHT}px; --fd-banner-height: ${HEADER_HEIGHT}px; --scalar-custom-header-height: ${HEADER_HEIGHT}px; }
.agid-header { color-scheme: light; --agid-bg: #ffffff; --agid-fg: #0a0a0a; --agid-muted: #525252; --agid-line: rgba(0,0,0,.1); --agid-accent: #2563eb; --agid-hover: rgba(0,0,0,.05);
  position: sticky; top: 0; z-index: 60; width: 100%; box-sizing: border-box; background: var(--agid-bg); color: var(--agid-fg); border-bottom: 1px solid var(--agid-line);
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; font-size: 14px; line-height: 1.4; }
@media (prefers-color-scheme: dark) { .agid-header { color-scheme: dark; --agid-bg: #0a0a0a; --agid-fg: #fafafa; --agid-muted: #a3a3a3; --agid-line: rgba(255,255,255,.12); --agid-accent: #60a5fa; --agid-hover: rgba(255,255,255,.08); } }
html.light .agid-header, body.light-mode .agid-header { color-scheme: light; --agid-bg: #ffffff; --agid-fg: #0a0a0a; --agid-muted: #525252; --agid-line: rgba(0,0,0,.1); --agid-accent: #2563eb; --agid-hover: rgba(0,0,0,.05); }
html.dark .agid-header, body.dark-mode .agid-header { color-scheme: dark; --agid-bg: #0a0a0a; --agid-fg: #fafafa; --agid-muted: #a3a3a3; --agid-line: rgba(255,255,255,.12); --agid-accent: #60a5fa; --agid-hover: rgba(255,255,255,.08); }
.agid-header * { box-sizing: border-box; }
.agid-header a { color: inherit; text-decoration: none; }
.agid-bar { display: flex; align-items: center; gap: 24px; height: var(--agid-h); max-width: 1400px; margin: 0 auto; padding: 0 20px; }
.agid-brand { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 15px; white-space: nowrap; }
.agid-brand img { display: block; height: auto; }
.agid-tag { font-weight: 500; font-size: 12px; color: var(--agid-muted); border: 1px solid var(--agid-line); border-radius: 999px; padding: 1px 8px; }
.agid-nav { display: flex; align-self: stretch; gap: 4px; flex: 1; }
.agid-nav .agid-link { display: flex; align-items: center; padding: 0 12px; color: var(--agid-muted); font-weight: 500; border-bottom: 2px solid transparent; margin-bottom: -1px; transition: color .15s, background-color .15s; }
.agid-nav .agid-link:hover { color: var(--agid-fg); background: var(--agid-hover); }
.agid-nav .agid-link[aria-current="page"], .agid-menu-link[aria-current="page"] { color: var(--agid-fg); border-bottom-color: var(--agid-accent); font-weight: 600; }
.agid-actions { display: flex; align-items: center; gap: 8px; }
.agid-actions .agid-product { padding: 6px 10px; border-radius: 6px; color: var(--agid-muted); font-weight: 500; }
.agid-actions .agid-product:hover { color: var(--agid-fg); background: var(--agid-hover); }
.agid-console { padding: 6px 12px; border-radius: 6px; border: 1px solid var(--agid-line); font-weight: 600; transition: background-color .15s; }
.agid-console:hover { background: var(--agid-hover); }
.agid-header a:focus-visible, .agid-burger:focus-visible { outline: 2px solid var(--agid-accent); outline-offset: 2px; border-radius: 6px; }
.agid-burger { display: none; margin-left: auto; min-width: 44px; height: 44px; padding: 0 12px; gap: 8px; align-items: center; justify-content: center; font: inherit; font-weight: 500; border: 1px solid var(--agid-line); border-radius: 8px; background: transparent; color: inherit; cursor: pointer; }
.agid-burger .agid-close { display: none; }
.agid-header[data-open="true"] .agid-burger .agid-open { display: none; }
.agid-header[data-open="true"] .agid-burger .agid-close { display: block; }
.agid-menu { display: none; }
@media (max-width: 767px) {
  .agid-bar { gap: 12px; padding: 0 12px; }
  .agid-nav, .agid-actions { display: none; }
  .agid-burger { display: flex; }
  .agid-header[data-open="true"] .agid-menu { display: flex; flex-direction: column; position: absolute; top: 100%; left: 0; right: 0; padding: 8px 12px 12px; background: var(--agid-bg); border-bottom: 1px solid var(--agid-line); box-shadow: 0 12px 24px rgba(0,0,0,.12); }
  .agid-menu-link { padding: 12px 8px; border-bottom: 1px solid var(--agid-line); font-size: 15px; color: var(--agid-muted); }
  .agid-menu-link:last-child { border-bottom: 0; }
  .agid-menu-link[aria-current="page"] { color: var(--agid-fg); border-bottom-color: var(--agid-line); box-shadow: inset 3px 0 0 var(--agid-accent); padding-left: 12px; }
}
`;

/** Opens the phone menu and marks the section of the current address. */
export const HEADER_JS = `(function () {
  var header = document.getElementById("agid-header");
  if (!header || header.getAttribute("data-bound")) return;
  header.setAttribute("data-bound", "1");
  var burger = document.getElementById("agid-burger");
  var menu = document.getElementById("agid-menu");
  function section(path) {
    path = path.replace(/\\/+$/, "");
    if (path === "${API_REFERENCE_PATH}" || path.indexOf("${API_REFERENCE_PATH}/") === 0) return "api";
    if (path === "${CLI_PATH}" || path.indexOf("${CLI_PATH}/") === 0) return "cli";
    return "guides";
  }
  function setOpen(open) {
    header.setAttribute("data-open", open ? "true" : "false");
    burger.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) menu.removeAttribute("hidden"); else menu.setAttribute("hidden", "");
  }
  function sync() {
    var active = section(location.pathname);
    var links = header.querySelectorAll("[data-section]");
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute("data-section") === active) links[i].setAttribute("aria-current", "page");
      else links[i].removeAttribute("aria-current");
    }
  }
  burger.addEventListener("click", function () { setOpen(header.getAttribute("data-open") !== "true"); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setOpen(false); });
  window.matchMedia("(min-width: 768px)").addEventListener("change", function (e) { if (e.matches) setOpen(false); });
  ["pushState", "replaceState"].forEach(function (name) {
    var original = history[name];
    history[name] = function () { var r = original.apply(this, arguments); sync(); return r; };
  });
  window.addEventListener("popstate", sync);
  sync();
})();`;

/** The whole header (markup + script) as one HTML string, for pages that are not built with React. */
export const HEADER_BLOCK = `${HEADER_HTML}\n<script>${HEADER_JS}</script>`;
