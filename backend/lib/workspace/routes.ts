import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { invalidRequest } from "../api/invalid";
import { body, json, routeWith } from "../api/route";
import type { ApiEnv } from "../api/route";
import { errorBody } from "../api/schemas";
import { address, availability, rename } from "./address";
import { branding, updateBrand } from "./branding";
import { logoResponse } from "./logo";

const color = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .toLowerCase();
const colors = { accent: color, headerBackground: color, headerText: color };
export const displaySchema = z.object({
  publicHeader: z.boolean(),
  customColors: z.boolean(),
  ...colors,
  logoUrl: z.string().nullable(),
});
const brand = displaySchema.extend({ canEdit: z.boolean() }).openapi("WorkspaceBranding");
const patch = z
  .strictObject({
    ...colors,
    publicHeader: z.boolean(),
    logo: z.string().max(699_100).nullable().openapi({
      description: "PNG, WebP or static SVG as a base64 data URL under 512 KiB. Null resets it.",
    }),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Choose at least one field");
const slug = z.string().trim().toLowerCase().max(200);
const current = z
  .object({
    slug: z.string(),
    mailDomain: z.string(),
    impact: z.string(),
    canEdit: z.boolean(),
    nextAllowedAt: z.string().nullable(),
    serverTime: z.string(),
  })
  .openapi("WorkspaceAddress");
const available = z.object({
  slug: z.string(),
  available: z.boolean(),
  reason: z.string().nullable(),
});
const change = z.strictObject({ currentSlug: slug, slug, confirm: z.literal(true) });
const cooldown = errorBody.extend({ nextAllowedAt: z.string(), serverTime: z.string() });
const tags = ["Workspace"];

export function workspaceRoutes(
  prefix: string,
  identify: MiddlewareHandler<ApiEnv>,
  documented: boolean,
): OpenAPIHono<ApiEnv> {
  const route = <const R extends Parameters<typeof routeWith>[2]>(r: R) =>
    routeWith(identify, documented, r);
  const base = `${prefix}/workspace`;
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(
      route({
        method: "get",
        path: `${base}/availability`,
        tags,
        summary: "Check a workspace mail suffix",
        request: { query: z.object({ slug }) },
        responses: { 200: json(available, "Availability and reason") },
      }),
      async (c) => c.json(await availability(c.req.valid("query").slug), 200),
    )
    .openapi(
      route({
        method: "get",
        path: `${base}/address`,
        tags,
        summary: "Read the address and change deadline",
        responses: { 200: json(current, "Current address and server time") },
      }),
      async (c) => c.json(await address(c.var.caller), 200),
    )
    .openapi(
      route({
        method: "patch",
        path: `${base}/address`,
        tags,
        summary: "Confirm an address change (Admin)",
        description:
          "Changes all agent mailboxes together. The old addresses stop working and remain reserved. Once every 24 hours.",
        request: { body: body(change) },
        responses: {
          200: json(current, "New address"),
          429: {
            ...json(cooldown, "Next allowed time"),
            headers: { "Retry-After": { schema: { type: "integer" } } },
          },
        },
      }),
      async (c) => {
        const result = await rename(c.var.caller, c.req.valid("json"));
        if ("error" in result) {
          c.header(
            "Retry-After",
            String(
              Math.ceil((Date.parse(result.nextAllowedAt) - Date.parse(result.serverTime)) / 1000),
            ),
          );
          return c.json(result, 429);
        }
        return c.json(result, 200);
      },
    )
    .openapi(
      route({
        method: "get",
        path: `${base}/branding`,
        tags,
        summary: "Read workspace branding",
        responses: { 200: json(brand, "Header and colours") },
      }),
      async (c) => c.json(await branding(c.var.caller), 200),
    )
    .openapi(
      route({
        method: "patch",
        path: `${base}/branding`,
        tags,
        summary: "Customize the public header, colours and logo (Admin)",
        request: { body: body(patch) },
        responses: { 200: json(brand, "Updated branding") },
      }),
      async (c) => c.json(await updateBrand(c.var.caller, c.req.valid("json")), 200),
    );
}

export const logoRoute = new OpenAPIHono({ defaultHook: invalidRequest }).openapi(
  createRoute({
    method: "get",
    path: "/v1/workspace/logo/{token}",
    tags,
    summary: "Load a published logo by its current link",
    security: [],
    request: { params: z.object({ token: z.string().max(80) }) },
    responses: {
      200: {
        description: "Logo image",
        content: Object.fromEntries(
          ["image/png", "image/webp", "image/svg+xml"].map((type) => [
            type,
            { schema: z.string().openapi({ format: "binary" }) },
          ]),
        ),
      },
      404: json(errorBody, "No such logo"),
    },
  }),
  async (c) => (await logoResponse(c.req.valid("param").token)) as never,
);
