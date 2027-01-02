import {
  AVATAR_COLORS,
  AVATAR_EYES,
  AVATAR_SHAPES,
  isColor,
  isEyes,
  isShape,
} from "@/lib/agent/avatar";
import type { Avatar } from "@/lib/agent/avatar";

/** The names of a look as stored or asked for, before they are checked. */
export type AvatarNames = { shape?: string; eyes?: string; color?: string };

/** The look of an avatar, falling back to the first of each list for a value an older record may still hold. */
export const normalizeAvatar = ({ shape = "", eyes = "", color = "" }: AvatarNames): Avatar => ({
  shape: isShape(shape) ? shape : AVATAR_SHAPES[0],
  eyes: isEyes(eyes) ? eyes : AVATAR_EYES[0],
  color: isColor(color) ? color : AVATAR_COLORS[0],
});
