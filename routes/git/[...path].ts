import { defineHandler } from "void";
import { gitResponse } from "@/server/repos/git";

/** Git over HTTPS for repositories (src/server/repos/git.ts). It knows only AgenticID Git tokens; no session, no cookie. */
const handle = defineHandler((c) => gitResponse(c.req.raw));

export const GET = handle;
export const POST = handle;
