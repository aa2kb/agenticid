import { defineHandler } from "void";

/** There is no /pricing page: visitors go to the waiting list instead of a 404 (docs/access-requests.md). */
export const GET = defineHandler((c) => c.redirect("/request-access" as never));
