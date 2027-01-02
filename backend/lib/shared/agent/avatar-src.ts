import type { Avatar } from "./avatar";

/** The address of an avatar's image (the stock Avatar image shows it): a draft is just another address. */
export const avatarSrc = (
  { shape, eyes, color }: Avatar,
  frame: "square" | "card" = "square",
): string => `/api/avatars/${shape}-${color}-${eyes}.svg${frame === "card" ? "?frame=card" : ""}`;
