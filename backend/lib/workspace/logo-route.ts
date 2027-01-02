import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import { json } from "../api/route";
import { errorBody } from "../api/schemas";
import { logoResponse } from "./logo-response";

/** Longer than any logo link this app makes. */
const MAX_TOKEN = 80;
const image = { schema: z.string().openapi({ format: "binary" }) };

const readLogo = createRoute({
  method: "get",
  path: "/v1/workspace/logo/{token}",
  tags: ["Workspace"],
  summary: "Load a published logo by its current link",
  security: [],
  request: { params: z.object({ token: z.string().max(MAX_TOKEN) }) },
  responses: {
    200: {
      description: "Logo image",
      content: { "image/png": image, "image/webp": image, "image/svg+xml": image },
    },
    404: json(errorBody, "No such logo"),
  },
});

/** The published logo of a workspace, for anyone with its link. */
export const logoRoute = new OpenAPIHono({ defaultHook: invalidRequest }).openapi(
  readLogo,
  async (c) => logoResponse(c.req.valid("param").token),
);
