/**
 * The look of an agent's avatar, saved on the agent record: a blob shape (the Bloub shapes of the approved mockup), animated eyes and a colour. Shared by the
 * console, the API and the CLI so that every one accepts the same names. No mouths, no borders.
 */
export const AVATAR_SHAPES = ["round", "clover", "soft", "star", "cloud", "ripple"] as const;
export const AVATAR_EYES = ["oval", "round", "relaxed"] as const;
export const AVATAR_COLORS = ["emerald", "blue", "violet", "amber", "rose"] as const;

export type AvatarShape = (typeof AVATAR_SHAPES)[number];
export type AvatarEyes = (typeof AVATAR_EYES)[number];
export type AvatarColor = (typeof AVATAR_COLORS)[number];
export type Avatar = { shape: AvatarShape; eyes: AvatarEyes; color: AvatarColor };

const pick = <T>(list: readonly T[], random: () => number): T =>
  list[Math.floor(random() * list.length)] as T;

/** A random avatar. `random` is injectable for tests. */
export const randomAvatar = (random: () => number = Math.random): Avatar => ({
  shape: pick(AVATAR_SHAPES, random),
  eyes: pick(AVATAR_EYES, random),
  color: pick(AVATAR_COLORS, random),
});

export const isShape = (value: string): value is AvatarShape =>
  (AVATAR_SHAPES as readonly string[]).includes(value);
export const isEyes = (value: string): value is AvatarEyes =>
  (AVATAR_EYES as readonly string[]).includes(value);
export const isColor = (value: string): value is AvatarColor =>
  (AVATAR_COLORS as readonly string[]).includes(value);

/** The address of an avatar's image (the stock Avatar image shows it): a draft is just another address. */
export const avatarSrc = (a: Avatar, frame: "square" | "card" = "square"): string =>
  `/api/avatars/${a.shape}-${a.color}-${a.eyes}.svg${frame === "card" ? "?frame=card" : ""}`;
