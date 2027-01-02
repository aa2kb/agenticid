import { AVATAR_COLORS } from "./avatar";
import type { AvatarColor } from "./avatar";

const COLORS: ReadonlySet<string> = new Set(AVATAR_COLORS);

/** Whether an avatar can have this colour. */
export const isColor = (value: string): value is AvatarColor => COLORS.has(value);
