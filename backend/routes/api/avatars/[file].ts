import { defineHandler } from "void";

import { avatarSvg } from "@/server/agents/avatar/avatar-svg";
import { parseAvatarFile } from "@/server/agents/avatar/parse-avatar-file";

/** An avatar's picture: GET /api/avatars/<shape>-<color>-<eyes>.svg (add ?frame=card for the portrait of a profile card). Public and the same forever for the same name, so it is cached for good. */
export const GET = defineHandler((c) => {
  const look = parseAvatarFile(c.req.param("file") ?? "");
  if (!look) return c.json({ error: { code: "not_found", message: "Not found" } }, 404);
  return c.body(avatarSvg(look, c.req.query("frame") === "card" ? "card" : "square"), 200, {
    "content-type": "image/svg+xml; charset=utf-8",
    "cache-control": "public, max-age=31536000, immutable",
  });
});
