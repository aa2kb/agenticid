import { defineHandler } from "void";

import { apiLlmsText } from "@/server/api/app";

/** The API in plain text for agents: GET /llms.txt. */
export const GET = defineHandler((c) => c.text(apiLlmsText()));
