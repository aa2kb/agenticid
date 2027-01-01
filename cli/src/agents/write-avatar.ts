import type { Avatar } from "@/lib/api/operations";

/** Writes how an avatar looks. */
export function writeAvatar({ shape, eyes, color }: Avatar): string {
  return `${shape} / ${eyes} / ${color}`;
}
