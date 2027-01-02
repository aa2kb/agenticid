import { defineHandler } from "void";

import { apiDocument } from "@/server/api/api-document";

/**
 * The OpenAPI description of the public API with its CLI samples: GET /api/openapi.json (the same document as
 * /v1/openapi.json). The API reference site loads it from here, so it is same-origin on agenticid.cloud/docs/api-reference
 * (backend/lib/shared/hosts/host-redirect.ts).
 */
export const GET = defineHandler((c) =>
  c.json(apiDocument(), 200, {
    "cache-control": "public, max-age=300",
    "access-control-allow-origin": "*",
  }),
);
