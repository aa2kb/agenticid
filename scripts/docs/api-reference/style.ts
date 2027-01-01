import { HEADER_CSS } from "../../../docs/shared/site-header.ts";

/** The style of the API reference page around Scalar. */
export const style = `${HEADER_CSS}
:root { color-scheme: light dark; }
body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
html body [data-scalar-scroll-header] header > button.scalar-icon-button { width: auto; height: 44px; aspect-ratio: auto; display: flex; align-items: center; gap: 8px; padding: 0 10px; }
html body [data-scalar-scroll-header] header > button.scalar-icon-button > svg { width: 20px; height: 20px; flex: none; }
html body [data-scalar-scroll-header] header > button.scalar-icon-button > .sr-only { position: static; width: auto; height: auto; margin: 0; padding: 0; overflow: visible; clip: auto; clip-path: none; white-space: nowrap; font-size: 13px; font-weight: 500; }
.missing { max-width: 560px; margin: 80px auto; padding: 0 20px; }
/* Scalar draws the introduction's description lazily behind a 760px placeholder that collapses about a second after
   load, pulling every operation below it up the page (a 0.137 layout shift at 768px, issue 353). The placeholder holds no
   content, so it takes no height; the description still renders in its place when Scalar fills it in. */
#app [data-testid="lazy-container"][data-placeholder="true"][id$="/description/introduction"] { height: 0 !important; }
`;
