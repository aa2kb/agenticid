import { AVATAR_SHAPES } from "./avatar";
import type { AvatarShape } from "./avatar";

const SHAPES: ReadonlySet<string> = new Set(AVATAR_SHAPES);

/** Whether an avatar can have this shape. */
export const isShape = (value: string): value is AvatarShape => SHAPES.has(value);
