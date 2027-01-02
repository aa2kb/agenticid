import { defineHandler } from "void";

import { redirectTo } from "@/server/answers/redirect-to";

/** There is no /sign-up page: visitors go to the waiting list instead of a 404 (docs/access-requests.md). */
export const GET = defineHandler((c) => redirectTo(c, "/request-access"));
