import { z } from "@hono/zod-openapi";

import { MAX_LOGO_TEXT } from "../logo";

const color = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .toLowerCase();
const colors = { accent: color, headerBackground: color, headerText: color };

/** The header, colours and logo everything a workspace publishes shows. */
export const displaySchema = z.object({
  publicHeader: z.boolean(),
  customColors: z.boolean(),
  ...colors,
  logoUrl: z.string().nullable(),
});
export const brandingAnswer = displaySchema
  .extend({ canEdit: z.boolean() })
  .openapi("WorkspaceBranding");
export const brandingChange = z
  .strictObject({
    ...colors,
    publicHeader: z.boolean(),
    logo: z.string().max(MAX_LOGO_TEXT).nullable().openapi({
      description: "PNG, WebP or static SVG as a base64 data URL under 512 KiB. Null resets it.",
    }),
  })
  .partial()
  .refine((change) => Object.keys(change).length > 0, "Choose at least one field");
