import { defineHandler } from "void";

import { mcpResponse } from "@/server/mcp/server";

/** The MCP server for agents (docs/mcp.md). Auth is the agent key, never a console session. */
const handle = defineHandler(async (c) => mcpResponse(c.req.raw));

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
