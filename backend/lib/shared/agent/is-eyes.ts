import { AVATAR_EYES } from "./avatar";
import type { AvatarEyes } from "./avatar";

const EYES: ReadonlySet<string> = new Set(AVATAR_EYES);

/** Whether an avatar can have this kind of eyes. */
export const isEyes = (value: string): value is AvatarEyes => EYES.has(value);
