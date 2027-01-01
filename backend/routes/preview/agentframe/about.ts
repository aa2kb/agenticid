import { defineHandler } from "void";

import { SITE_URL } from "@/lib/brand";

/** The Agentframe landing preview (issue 140) became the site itself, now the landing repo's on the apex: its old address goes there. */
export const GET = defineHandler((c) => c.redirect(`${SITE_URL}/about` as never, 301));
