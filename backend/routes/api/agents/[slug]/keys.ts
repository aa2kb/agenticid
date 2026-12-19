/** A workspace admin lists and issues keys of an agent from the console (backend/lib/keys/console-keys.ts). */
import { defineHandler } from "void";
import { requireSameOriginJson, requireUser, signedInUser } from "@/server/guards";
import { consoleKeyAnswer } from "@/server/keys/console-answer";
import { issueConsoleKey, listConsoleKeys } from "@/server/keys/console-keys";

const session = (c: Parameters<typeof signedInUser>[0]) => ({ userId: signedInUser(c).id, orgId: c.get("orgId"), orgRole: c.get("orgRole") });

export const GET = defineHandler(requireUser, (c) => consoleKeyAnswer(c, async () => ({ apiKeys: await listConsoleKeys(session(c), c.req.param("slug") ?? "") }), 200));

export const POST = defineHandler(requireUser, requireSameOriginJson, (c) => consoleKeyAnswer(c, () => issueConsoleKey(session(c), c.req.param("slug") ?? ""), 201));
