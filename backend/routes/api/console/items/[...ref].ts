import { consolePage } from "@/server/console-page";

import { loader } from "../../../../pages/items/[...ref].server";

export const GET = consolePage(loader);
