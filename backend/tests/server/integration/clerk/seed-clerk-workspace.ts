import { workspaces } from "@schema";
import { db } from "void/db";

type ClerkWorkspace = { id: string; clerkOrgId: string; name: string; slug: string };

/** Stores a workspace that belongs to a Clerk organization. */
export async function seedClerkWorkspace(workspace: ClerkWorkspace): Promise<void> {
  await db
    .insert(workspaces)
    .values({ ...workspace, mailDomain: "example.test", createdAt: new Date() });
}
