import type { AvatarColor } from "@/lib/agent/avatar";

/** The backdrop and status colour a card takes from an avatar colour; the picture uses them for its eyes and its light side. */
export const AVATAR_TONES: Readonly<Record<AvatarColor, { backdrop: string; status: string }>> = {
  emerald: { backdrop: "#0b2829", status: "#4ce5b4" },
  blue: { backdrop: "#101d39", status: "#67aeff" },
  violet: { backdrop: "#271641", status: "#bfa1ff" },
  amber: { backdrop: "#33200e", status: "#ffd483" },
  rose: { backdrop: "#361727", status: "#ff9db7" },
};
