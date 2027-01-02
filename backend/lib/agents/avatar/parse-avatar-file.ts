import type { Avatar } from "@/lib/agent/avatar";
import { isColor } from "@/lib/agent/is-color";
import { isEyes } from "@/lib/agent/is-eyes";
import { isShape } from "@/lib/agent/is-shape";

/** `round-emerald-oval.svg` → the look it names, or null. */
export function parseAvatarFile(file: string): Avatar | null {
  const [shape = "", color = "", eyes = "", extra] = file.replace(/\.svg$/, "").split("-");
  if (extra !== undefined) return null;
  return isShape(shape) && isColor(color) && isEyes(eyes) ? { shape, eyes, color } : null;
}
