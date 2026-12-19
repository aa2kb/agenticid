import { defineHandler } from "void";

/** The Agentframe landing preview (issue 140) became the site itself: its old address goes to the new one. */
export const GET = defineHandler((c) => c.redirect("/about" as never));
