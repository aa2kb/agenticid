// An SVG image follows the color-scheme of the element it is in, including a site's own theme.
const STYLE =
  ".mark{color:#131a29}@media (prefers-color-scheme: dark){.mark{color:#ffffff}}" +
  ".mark path,.mark circle{fill:currentColor}";

/** Draws the logo in one ink that is dark on light pages and white on dark ones, and keeps its shapes. */
export function drawInInk(transform: string, artwork: string): string {
  return `<g class="mark"><style>${STYLE}</style><g transform="${transform}">${artwork}</g></g>`;
}
