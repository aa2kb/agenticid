import { consolePage } from "@/server/console-page";

import { loader } from "../../../../pages/rsvp/[token].server";

export const GET = consolePage(loader);
