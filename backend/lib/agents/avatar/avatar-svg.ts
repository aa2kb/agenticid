/**
 * An agent's avatar as an SVG image: a soft blob with eyes, completely still. The console swaps in a short "wake" or "settle"
 * picture (see lib/agent/avatar-motion.ts) while the pointer is over an avatar, so nothing moves on its own. No mouth, no border.
 * The console shows it through the stock Avatar image (GET /api/avatars/<shape>-<color>-<eyes>.svg), so the same
 * picture is used in the directory, the profile card and the editor, and a draft is just another address.
 */
import type { Avatar, AvatarColor, AvatarEyes } from "@/lib/agent/avatar";
import type { Motion } from "@/lib/agent/avatar-motion";

import { avatarReaction } from "./avatar-reaction";
import { AVATAR_TONES } from "./avatar-tones";
import { blobPath } from "./blob-path";
import { normalizeAvatar } from "./normalize-avatar";
import type { AvatarNames } from "./normalize-avatar";

/** The card is the portrait of the profile card (4:5, the blob in its upper half); the square is for small pictures. */
export type AvatarFrame = "square" | "card";

const SIZES: Readonly<Record<AvatarFrame, string>> = {
  square: 'viewBox="-24 -24 48 48" width="96" height="96"',
  card: 'viewBox="-24 -20 48 60" width="192" height="240"',
};

/** Half the width and height of the open eyes of each look. */
const EYES: Readonly<Record<AvatarEyes, { rx: number; ry: number }>> = {
  oval: { rx: 1.8, ry: 3.05 },
  round: { rx: 2.2, ry: 2.2 },
  relaxed: { rx: 2.4, ry: 1.25 },
};

/** The dark side of each colour. */
const SHADES: Readonly<Record<AvatarColor, string>> = {
  emerald: "#087b66",
  blue: "#2a58ba",
  violet: "#7445ca",
  amber: "#c07721",
  rose: "#b53867",
};

/** The colours of the blob and the glow around it. */
function gradients(color: AvatarColor): string {
  const light = AVATAR_TONES[color].status;
  return (
    `<defs><linearGradient id="s" x2="85%" y2="100%"><stop stop-color="${light}"/><stop offset="1" stop-color="${SHADES[color]}"/></linearGradient>` +
    `<radialGradient id="h"><stop stop-color="${light}" stop-opacity=".28"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient></defs>`
  );
}

/** The blob with its eyes, and what moves in them. */
function face({ shape, eyes, color }: Avatar, motion?: Motion): string {
  const { rx, ry: fullHeight } = EYES[eyes];
  const { ry, leftEye, rightEye, glance, lean, squash } = avatarReaction(motion, fullHeight);
  const left = `<ellipse cx="-4.1" cy="0" rx="${rx}" ry="${ry}">${leftEye}</ellipse>`;
  const right = `<ellipse cx="4.1" cy="0" rx="${rx}" ry="${ry}">${rightEye}</ellipse>`;
  const ink = AVATAR_TONES[color].backdrop;
  const blob = `<path d="${blobPath(shape)}" fill="url(#s)"/><g fill="${ink}">${glance}${left}${right}</g>`;
  return lean ? `<g>${lean}<g>${squash}${blob}</g></g>` : blob;
}

/** The avatar picture. Without `motion` it is still; with one it plays that reaction once and holds its last pose. */
export function avatarSvg(
  names: AvatarNames,
  frame: AvatarFrame = "square",
  motion?: Motion,
): string {
  const look = normalizeAvatar(names);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" ${SIZES[frame]}>${gradients(look.color)}` +
    `<circle r="24" fill="url(#h)"/>${face(look, motion)}</svg>`
  );
}
