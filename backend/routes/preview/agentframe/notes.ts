import { defineHandler } from "void";

import { SITE_URL } from "@/lib/brand";
import { redirectTo } from "@/server/answers/redirect-to";

/** The Agentframe landing preview (issue 140) became the site itself, now the landing repo's on the apex: its old address goes there. */
export const GET = defineHandler((c) => redirectTo(c, `${SITE_URL}/notes`, 301));
