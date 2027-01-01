import { z } from "@hono/zod-openapi";

/** A day or a time as a caller sends it. */
export const day = z.string().openapi({ example: "2026-12-14" });
export const when = z.string().openapi({
  description:
    "A day (2026-12-14) or an instant with an offset (2026-12-14T09:00:00+04:00); a time without an offset is read in Dubai time (UTC+4)",
});
