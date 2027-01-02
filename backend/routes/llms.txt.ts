import { defineHandler } from "void";

import { apiDocument } from "@/server/api/api-document";
import { llmsText } from "@/server/api/llms";

/** The API in plain text for agents: GET /llms.txt. */
export const GET = defineHandler((c) => c.text(llmsText(apiDocument())));
