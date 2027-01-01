import { consolePage } from "@/server/console-page";

import { loader } from "../../../pages/org-chart.server";

export const GET = consolePage(loader);
