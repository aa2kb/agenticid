import { z } from "@hono/zod-openapi";

/** Link fields every item carries when it is read . Spread into the item's schema. */
export const linkFields = {
  url: z.string().optional().openapi({
    description:
      "The item's permanent link, the same address in the console, the API, the CLI and MCP. Added to every read (GET); a link never grants access",
    example: "https://app.agenticid.cloud/items/task/tk_0123456789abcdef",
  }),
  parent: z
    .object({
      ref: z.string().nullable().openapi({
        description:
          "The parent's reference, such as `list/tl_…`; null when the parent is a console area",
      }),
      url: z.string().openapi({ description: "The parent's permanent link, or the console area" }),
    })
    .optional()
    .openapi({
      description:
        "Where the item lives today (a file's folder, a row's table, a task's list); read from current data, so it follows a move. Added to every read (GET)",
    }),
};
