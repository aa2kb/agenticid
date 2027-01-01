// House hero banner frame. Copy to .github/assets/banner.mjs, fill the three PRODUCT parts, run it
// from the repo root (node .github/assets/banner.mjs) and commit banner-light.svg and banner-dark.svg.
// The frame is identical in every repo: 1120 x 330, top-left and bottom-right corners cut at 40,
// a 32 px grid drifting diagonally, the logo mark and wordmark on the left, a short mono tagline under them,
// and the product's own motion on the right half (x 540 to 1100).
// Self-contained: CSS animation only, no scripts, fonts or external images. Motion only when the reader allows it.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// PRODUCT 1: name, alt description, tagline (3 verbs, upper case, separated by " / ") and logo paths.
const NAME = "AgenticID";
const DESC = "Two agents with their own inboxes exchange email, with files and calendar alongside.";
const TAGLINE = "MAIL / SHARE / SCHEDULE";
const MARK = {
  viewBox: "358 284 308 323",
  path: "M465 306.3 455 330.8 391 362C388.8 430 404 490 442.5 536.5L435 554.5C390 508 368 435 374.3 350.5Z M559 306.3 649.7 350.5C653 394 649 442 632.5 485L622.4 460C631 429 634.5 394 632.8 362L569 330.8Z M392 513 403.5 532.3 384.4 579.8H440.7L464.9 520.7C496 536 528 536 559.1 520.7L583.3 579.8H639.6L615.5 520.2C608 533 598 545 588.8 554.5L581.5 536.5C592 525 600 512 607 499L599 479 610.1 459.8 666 597.7H571.6L549.8 543.9C525 552 499 552 474 544L452.4 597.7H358Z M408.7 374.5C437 360 473 340.7 512 340.7 551 340.7 587 360 615.3 374.5 620 450 573 514.3 512 514.3 483 514.3 457 499 438 477L445.4 457.6C462 482 487 496.5 512 496.5 559 496.5 597.6 448 597.6 385.2C570 371 539 358.6 512 358.6 483 358.6 453 371 426.4 385.2 426.4 394 426.8 402 427.8 408.5Q420 418.5 414.2 430C410 413 407 395 408.7 374.5Z M441.5 394 475 312C482 295 496 284 512 284 528 284 542 295 549 312L586 402C585 414 582 425 578.3 433.2 562 409 539 394.3 512 394.3 475 394.3 444 420 422.4 485L413.2 460C430 410 468 376.4 512 376.4 531 376.4 548 382 562.8 392.1L531 315C527 306 520 302 512 302 504 302 497 306 493 315L468 375.5Q453 382.5 441.5 394Z M550.1 445.4a38.1 38.1 0 1 0-76.2 0 38.1 38.1 0 1 0 76.2 0ZM532.2 445.4a20.2 20.2 0 1 0-40.4 0 20.2 20.2 0 1 0 40.4 0Z M476.8 566.8Q494 579 512 587.4Q530 579 547.2 566.8L554 583.6Q534 597.5 512 607Q490 597.5 470 583.6Z",
};
const WORDMARK = {
  viewBox: "263.5 636.5 497 103.5",
  ratio: 4.8,
  path: "M307.65 661.1H322V717.15H307.7V710.65C303.4 715.5 297.1 718.65 291.2 718.5 275.95 719.45 263.5 706.05 263.5 689 263.9 672.9 274.1 660.25 289.25 659.75 297.85 659.5 303.4 663 307.55 667.55ZM307.85 689.3C307.95 679.85 300.95 672.65 293.05 672.9 284.65 672.65 278.35 680 278.45 689.15 278.15 697.05 284.25 705 291.1 705.25 300.5 706.55 307.55 699.35 307.85 689.3Z M374.45 661.1H388.7V711.45C389 728.95 378 740 359.45 740.05 346.8 740 337.45 734.5 332.6 726.3L344.95 719C347 724.95 352.85 727.65 359.9 727.55 368.1 727.45 373.6 722.45 374.1 713.85V708.55C369.55 713 365.35 716.25 356.2 716.25 340.4 715.2 331.15 702.95 330.95 688.2 331.15 672.15 341.45 660 357.4 659.65 364.35 660 369.45 662 374.4 667.55ZM374.55 688.7C374.45 679.6 369 672.9 359.5 672.75 351.6 672.95 345.25 679.75 345.9 688.9 346.05 697.75 352.25 703.1 360 703.4 368 703.1 374.15 697.75 374.55 688.7Z M453.2 693.55H412.2C413.05 701.15 419.45 706.65 428.4 706.1 433.7 705.5 436.95 703 441.6 700.1L451.55 705.05C445.9 714.4 437.65 718.1 427.7 718.6 410 719.05 397.25 706.7 397.45 688.15 398.3 671.75 409.5 659.5 426.4 659.75 441.6 659.7 453.6 671.9 453.15 688.75ZM412.5 683.45H438.8C437.8 677.1 433.65 672.1 426.75 671.95 418.8 671.55 414.3 676.1 412.5 683.45Z M462.15 661.15H476.4V667.65C480.55 663.15 485.35 659.25 494.25 659.85 505.8 660 514.5 669.05 514.15 683.15V717.15H499.6V685.15C499.5 678.05 496 673.3 488.75 673 482.75 673 476.65 677.5 476.8 686.25V717.15H462.15Z M528.85 645.5H543.35V661.15H556.75V673.65H543.3V698.9C543.5 702.4 545.8 705.35 550 705.2 551.45 705.5 553.9 704.4 556.6 705.2V716.85C553.85 717.5 549.75 718.8 546 718.2 536.85 718.35 528.85 713 528.75 700.15V673.7H520.3V661.2H528.65Z M566.2 661.15H580.9V717.1H566.2Z M564.6 645.5a8.9 8.9 0 1 0 17.8 0a8.9 8.9 0 1 0 -17.8 0Z M644.7 676.45 631.75 681.45C629.4 676.55 624.9 673 619.2 673 610.8 672.65 604.95 679.95 604.75 688 604.7 698.3 610 705.2 619.45 705.45 623.2 705.45 629.35 703.5 632 696.75L644.3 701.85C642 711.85 630.4 718.45 620.35 718.6 602.45 719.05 590.15 706.1 590 689.4 590.1 672.9 601.5 659.65 619.75 659.65 630.8 660 640.95 665.95 644.7 676.45Z M678.25 661.15H692.95V717.15H678.25Z M676.7 645.5a8.9 8.9 0 1 0 17.8 0a8.9 8.9 0 1 0 -17.8 0Z M745.7 638.45H760.45V717.1H746V711C741.3 716.05 735 718.6 729.45 718.5 714.75 719 702.35 707.3 702.15 689 702.65 672.3 713 660.2 728 659.7 736.45 659.75 741.85 663 745.7 667.55ZM746.2 688.95C746 679.6 740 673 731.8 673 722.95 672.95 717.1 679.95 717.05 688.75 716.9 698.7 723.4 704.75 729.95 705.3 739.9 706.25 746.05 698.7 746.2 688.95Z",
};

// PRODUCT 2: the brand palettes. Keep the keys; the frame uses bg, mesh, meshOpacity, ink and tag.
const palettes = {
  light: {
    bg: "#F5F8FD",
    mesh: "#B4C3DE",
    meshOpacity: 0.5,
    ink: "#131A29",
    tag: "#2E307D",
    line: "#B4C3DE",
    accent: "#0B8FC0",
  },
  dark: {
    bg: "#0B1020",
    mesh: "#2A3A63",
    meshOpacity: 0.5,
    ink: "#FFFFFF",
    tag: "#C9CBFF",
    line: "#33466F",
    accent: "#14A4E3",
  },
};

// PRODUCT 3: the motion that shows what the product does, drawn inside x 540 to 1100, y 30 to 300.
// Add its keyframes to ART_CSS; they run inside the reduced-motion guard.
const ART_CSS = `.send{animation:flow 3.6s linear infinite}.reply{animation:flow 3.6s 1.8s linear infinite}.share{animation:flow 3.6s .9s linear infinite}.invite{animation:flow 3.6s 2.7s linear infinite}.dash{animation:flow 14s linear infinite}`;
function art(c) {
  const card = (x, y, w, label, sub) =>
    `<rect x="${x}" y="${y}" width="${w}" height="64" rx="8" fill="${c.bg}" stroke="${c.line}" stroke-width="1.5"/><circle cx="${x + 24}" cy="${y + 32}" r="5" fill="${c.accent}"/><text x="${x + 42}" y="${y + 30}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="15" font-weight="600" fill="${c.ink}">${label}</text><text x="${x + 42}" y="${y + 48}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="12" fill="${c.tag}">${sub}</text>`;
  const line = (d, cls) =>
    `<path d="${d}" stroke="${c.line}" stroke-width="2" fill="none" stroke-dasharray="3 7" stroke-linecap="round"/><path class="${cls}" d="${d}" pathLength="100" stroke="${c.accent}" stroke-width="7" stroke-linecap="round" stroke-dasharray="4 96" fill="none"/>`;
  return [
    line("M780 80H880", "send"),
    line("M880 104H780", "reply"),
    line("M640 124V200", "share"),
    line("M990 124V200", "invite"),
    card(560, 60, 220, "ada", "own inbox"),
    card(880, 60, 220, "bob", "own inbox"),
    card(560, 200, 160, "files", "shared drive"),
    card(740, 200, 160, "tasks", "assigned"),
    card(920, 200, 160, "calendar", "invites"),
  ].join("");
}

// The frame. Do not change below this line.
const W = 1120;
const H = 330;
const CUT = 40;
const mono = "ui-monospace,SFMono-Regular,Menlo,monospace";

function svg(theme) {
  const c = palettes[theme];
  const wordH = 46;
  const wordW = Math.round(WORDMARK.ratio * wordH);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="title desc">
<title id="title">${NAME}</title><desc id="desc">${DESC}</desc>
<defs>
 <pattern id="mesh" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" stroke="${c.mesh}" stroke-width="1.2" fill="none"/></pattern>
 <linearGradient id="wash"><stop stop-color="${c.bg}"/><stop offset="1" stop-color="${c.bg}" stop-opacity=".15"/></linearGradient>
 <clipPath id="frame"><path d="M${CUT} 0H${W}V${H - CUT}L${W - CUT} ${H}H0V${CUT}Z"/></clipPath>
</defs>
<style>
@keyframes flow{to{stroke-dashoffset:-100}}
@keyframes slide{to{transform:translate(32px,32px)}}
@keyframes rise{from{transform:translateY(10px);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:no-preference){
.mesh{animation:slide 12s linear infinite}
.mark{animation:rise .7s cubic-bezier(.22,1,.36,1) both}
.word{animation:rise .7s .15s cubic-bezier(.22,1,.36,1) both}
.tag{animation:fade .6s .45s ease-out both}
${ART_CSS}
}
</style>
<g clip-path="url(#frame)">
<rect width="${W}" height="${H}" fill="${c.bg}"/><rect class="mesh" x="-64" y="-64" width="${W + 96}" height="${H + 96}" fill="url(#mesh)" opacity="${c.meshOpacity}"/><rect width="${W}" height="${H}" fill="url(#wash)"/>
<g class="mark"><svg x="52" y="66" width="124" height="124" viewBox="${MARK.viewBox}"><path fill="${c.ink}" fill-rule="evenodd" d="${MARK.path}"/></svg></g>
<g class="word"><svg x="194" y="${128 - wordH / 2 + 4}" width="${wordW}" height="${wordH}" viewBox="${WORDMARK.viewBox}"><path fill="${c.ink}" fill-rule="evenodd" d="${WORDMARK.path}"/></svg></g>
<text class="tag" x="58" y="250" font-family="${mono}" font-size="22" letter-spacing="3" fill="${c.tag}">${TAGLINE}</text>
${art(c)}
</g>
</svg>
`;
}

const out = dirname(fileURLToPath(import.meta.url));
for (const theme of ["light", "dark"]) writeFileSync(join(out, `banner-${theme}.svg`), svg(theme));
