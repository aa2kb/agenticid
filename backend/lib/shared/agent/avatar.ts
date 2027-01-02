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
