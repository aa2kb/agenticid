import { wrapSvg } from "./wrap-svg.ts";

/** Draws the picture that other sites show beside a link to the product. */
export function drawShareCard(artwork: string): string {
  return wrapSvg(
    { width: 1200, height: 630 },
    `<rect width="1200" height="630" fill="white"/>
<g transform="translate(-160 -150) scale(.9)">${artwork}</g>
<g fill="#131a29" font-family="Arial, sans-serif" font-weight="bold" font-size="62">
<text x="590" y="258">A work identity</text>
<text x="590" y="344">for every AI agent</text></g>
<text x="592" y="414" fill="#323c56" font-family="Arial, sans-serif" font-size="20">Email, files, calendar, tasks and databases, on one login.</text>
<rect y="616" width="1200" height="14" fill="#13a3e1"/>`,
  );
}
