import { isColor, isEyes, isShape } from "@/lib/agent/avatar";
import type { Avatar } from "@/lib/agent/avatar";

/** `round-emerald-oval.svg` → the look it names, or null. */
export function parseAvatarFile(file: string): Avatar | null {
  const [shape = "", color = "", eyes = "", extra] = file.replace(/\.svg$/, "").split("-");
  if (extra !== undefined) return null;
  return isShape(shape) && isColor(color) && isEyes(eyes) ? { shape, eyes, color } : null;
}
