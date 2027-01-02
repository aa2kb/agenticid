import { defineHandler } from "void";

import { gitResponse } from "@/server/repos/git";

/** Git over HTTPS for repositories (backend/lib/repos/git.ts). It knows only AgenticID Git tokens; no session, no cookie. */
const handle = defineHandler(async (c) => gitResponse(c.req.raw));

export const GET = handle;
export const POST = handle;
