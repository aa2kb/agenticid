import { defineHandler } from "void";

import { clerkEvent } from "@/server/clerk-events";

export const POST = defineHandler((c) => clerkEvent(c.req.raw));
