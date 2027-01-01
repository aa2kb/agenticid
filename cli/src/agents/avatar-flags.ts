import type { Flag } from "../types";

/** The flags that say how an avatar looks. */
export const AVATAR_FLAGS: Flag[] = [
  {
    name: "avatar-shape",
    type: "string",
    description: "round, clover, soft, star, cloud or ripple",
  },
  { name: "avatar-eyes", type: "string", description: "oval, round or relaxed" },
  { name: "avatar-color", type: "string", description: "emerald, blue, violet, amber or rose" },
];
