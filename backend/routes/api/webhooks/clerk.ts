import { defineHandler } from "void";

import { clerkEvent } from "@/server/clerk-events";

export const POST = defineHandler(async (c) => clerkEvent(c.req.raw));
