import { consolePage } from "@/server/console-page";

import { loader } from "../../../../pages/repositories/[id].server";

export const GET = consolePage(loader);
