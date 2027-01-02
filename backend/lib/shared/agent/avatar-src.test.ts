import { expect, it } from "vitest";

import { avatarSrc } from "./avatar-src";

const look = { shape: "round", eyes: "oval", color: "emerald" } as const;

it("names the look in the address, and asks for the card only when it is not the square", () => {
  expect(avatarSrc(look)).toBe("/api/avatars/round-emerald-oval.svg");
  expect(avatarSrc(look, "square")).toBe("/api/avatars/round-emerald-oval.svg");
  expect(avatarSrc(look, "card")).toBe("/api/avatars/round-emerald-oval.svg?frame=card");
});
