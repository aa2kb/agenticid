import { defineHandler } from "void";

/** There is no /sign-up page: visitors go to the waiting list instead of a 404 (docs/access-requests.md). */
export const GET = defineHandler((c) => c.redirect("/request-access" as never));
