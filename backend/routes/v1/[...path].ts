import { defineHandler } from "void";

import { api } from "@/server/api/app";

/** The public agent API (docs/agent-api.md): everything under /v1 goes to one OpenAPI app. */
const handle = defineHandler(async (c) => api.fetch(c.req.raw, c.env));

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
// CORS preflight for the API reference's "Try it" (backend/lib/api/app.ts).
export const OPTIONS = handle;
