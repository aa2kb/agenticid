import type { AvatarColor } from "@/lib/agent/avatar";
import { AVATAR_TONES } from "@/server/agents/avatar-svg";
import type { TeamRole } from "./rules";

export const ROLE_LABEL: Record<TeamRole, string> = { owner: "Owner", manager: "Manager", member: "Member" };
export const ROLE_VARIANT = { owner: "primary-light", manager: "info-light", member: "secondary" } as const;

/** The card's backdrop and status dot for an avatar colour. */
export const toneOf = (color: AvatarColor) => AVATAR_TONES[color];

/** "2026-12-10T10:00:00Z" as "10 Dec 2026". */
export const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const shortDateTime = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** `member_invited` as "Member invited". */
export const humanAction = (action: string) => {
  const text = action.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};
