/**
 * Creates a workspace: first the Clerk Organization (the user becomes its admin), then the workspace row and its
 * audit entry together. If the rows cannot be written the organization is deleted again, so none is left behind.
 */
import { auditLog, workspaces } from "@schema";
import type { User } from "@schema";

import { MAIL_DOMAIN } from "@/lib/brand";
import { WORKSPACE_LIMIT_MESSAGE } from "@/lib/workspace/rules";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { createOrganization, deleteOrganization } from "./clerk-orgs";
import { apiError } from "./errors";
import type { ApiError } from "./errors";
import { newId } from "./ids";
import { logFailure } from "./log-failure";
import { allAgentsInsert } from "./teams/all-agents-insert";
import { mayCreateWorkspace } from "./workspace-creators";
import { workspaceInput } from "./workspace-input";
import type { WorkspaceInput } from "./workspace-input";
import { availability } from "./workspace/address";
import { reachedWorkspaceLimit, workspaceForOrg } from "./workspaces";

export type CreatedWorkspace = {
  workspace: { id: string; slug: string; name: string; orgId: string };
};

type Result =
  | { status: 201; body: CreatedWorkspace }
  | { status: 400 | 403 | 409 | 502; body: ApiError };

const fail = (status: 400 | 403 | 409 | 502, code: string, message: string): Result => ({
  status,
  body: apiError(code, message),
});

/**
 * Why this person or address cannot get a new workspace, or null. The database also keeps addresses unique; the
 * per-person limit is only counted here, so requests sent in the same instant can all pass it. Close that before
 * creation opens to everyone (M5).
 */
async function conflict(userId: string, slug: string): Promise<Result | null> {
  if (await reachedWorkspaceLimit(userId)) {
    return fail(409, "workspace_limit", WORKSPACE_LIMIT_MESSAGE);
  }
  const { reason } = await availability(slug);
  if (reason) return fail(409, "slug_taken", reason);
  return null;
}

/** The workspace row, its audit entry and its All Agents team: all or none. */
async function writeWorkspace(
  userId: string,
  orgId: string,
  { name, slug }: WorkspaceInput,
): Promise<string> {
  const id = newId("ws");
  const createdAt = new Date();
  await atomic([
    db.insert(workspaces).values({
      id,
      slug,
      name,
      clerkOrgId: orgId,
      mailDomain: MAIL_DOMAIN,
      teamUuid: crypto.randomUUID(),
      createdByUserId: userId,
      createdAt,
    }),
    db.insert(auditLog).values({
      id: newId("au"),
      workspaceId: id,
      actorType: "member",
      actorId: userId,
      action: "workspace.created",
      targetType: "workspace",
      targetId: id,
      createdAt,
    }),
    allAgentsInsert(id, createdAt),
  ]);
  return id;
}

async function discardOrganization(orgId: string): Promise<void> {
  // The organization has no workspace, so it shows no data; log it for clean-up if Clerk is unreachable.
  await deleteOrganization(orgId).catch((error) =>
    console.error(`Could not delete the unused Clerk organization ${orgId}`, error),
  );
}

export async function createWorkspace(
  user: User,
  sessionEmail: string | null,
  body: unknown,
): Promise<Result> {
  if (!mayCreateWorkspace(sessionEmail) || !user.clerkUserId) {
    return fail(403, "not_allowed", "Creating a team is not open to this account yet");
  }
  const input = workspaceInput.safeParse(body);
  if (!input.success) {
    return fail(
      400,
      "invalid_input",
      input.error.issues[0]?.message ?? "Check the name and address",
    );
  }
  const taken = await conflict(user.id, input.data.slug);
  if (taken) return taken;

  const orgId = await createOrganization(input.data.name, user.clerkUserId).catch((error) => {
    console.error("Clerk could not create the organization", error);
    return null;
  });
  if (!orgId) return fail(502, "sign_in_service", "Could not create the team. Try again");

  const created = (id: string): Result => ({
    status: 201,
    body: { workspace: { id, slug: input.data.slug, name: input.data.name, orgId } },
  });
  try {
    return created(await writeWorkspace(user.id, orgId, input.data));
  } catch (error) {
    // A lost answer can follow a successful write: keep the organization its workspace points to.
    const written = await workspaceForOrg(orgId).catch(
      logFailure("A new workspace could not be looked up"),
    );
    if (written) return created(written.id);
    await discardOrganization(orgId);
    // Two requests at once for one address: the unique column rejected the second one.
    const raced = await conflict(user.id, input.data.slug);
    if (raced) return raced;
    throw error;
  }
}
