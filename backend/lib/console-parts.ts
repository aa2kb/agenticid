import type { CloudContext } from "void";

import { partInput } from "./console/parts/part-input";
import type { Part } from "./console/parts/part-input";
import { MISSING, readPart } from "./console/parts/read-part";
import { apiError } from "./errors";
import { ADMIN_ROLE } from "./session-claims";
import { workspaceForOrg } from "./workspaces";

const ADMIN_PARTS: ReadonlySet<Part> = new Set(["people", "keys"]);

const invalid = (c: CloudContext): Response =>
  c.json(apiError("invalid_input", "Invalid section or parameters"), 400);
const forbidden = (c: CloudContext): Response =>
  c.json(apiError("forbidden", "Section unavailable"), 403);

function mayRead(c: CloudContext, part: Part): boolean {
  const expected = c.req.header("x-console-org");
  if (expected && expected !== c.get("orgId")) return false;
  return !ADMIN_PARTS.has(part) || c.get("orgRole") === ADMIN_ROLE;
}

/** Answers one section of a screen. Each one rechecks the session, so a stale tab cannot combine two organizations. */
export async function consolePart(c: CloudContext, name: string): Promise<Response> {
  if (!c.get("currentUser")) return c.json(apiError("unauthorized", "Sign in required"), 401);
  const parsed = partInput.safeParse({ ...c.req.query(), part: name });
  if (!parsed.success) return invalid(c);
  if (!mayRead(c, parsed.data.part)) return forbidden(c);
  const workspace = await workspaceForOrg(c.get("orgId"));
  if (!workspace) return forbidden(c);
  const data = await readPart(workspace, parsed.data);
  return data === MISSING ? invalid(c) : c.json(data);
}
