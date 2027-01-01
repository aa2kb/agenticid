import { consolePage } from "@/server/console-page";

import { loader } from "../../../../pages/agents/[slug].server";

export const GET = consolePage(loader);
