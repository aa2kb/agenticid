import { workspaces } from "@schema";
import { db } from "void/db";
import { z } from "zod";

import { request, TEST_ORIGIN } from "../../../support/app";
import { signIn, sessionToken } from "../../../support/clerk";
import type { TestUser } from "../../../support/clerk";
import { uniqueName } from "../../../support/unique-name";
import { clerkDouble } from "./clerk-double";

const created = z.object({ workspace: z.looseObject({ id: z.string(), orgId: z.string() }) });
const consolePage = z.object({ console: z.looseObject({ setup: z.unknown() }) });

type Created = z.infer<typeof created>["workspace"];
type ConsolePage = z.infer<typeof consolePage>["console"];

/** The headers of a JSON request from the console itself. */
export const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };

/** A new signed-in person without any workspace. */
export function person(): TestUser {
  return signIn(`${uniqueName("founder")}@example.com`, "Ada", "Lovelace");
}

/** Asks for a new workspace as this person. */
export async function createWorkspace(
  who: TestUser,
  input: unknown,
  headers: Record<string, string> = JSON_HEADERS,
): Promise<Response> {
  const body = JSON.stringify(input);
  return request("/api/workspaces", { cookie: who.token, method: "POST", body, headers });
}

/** The new workspace in an answer. */
export async function workspaceIn(response: Response): Promise<Created> {
  return created.parse(await response.json()).workspace;
}

/** The data of a console page. */
export async function pageData(path: string, token: string): Promise<unknown> {
  return (await request(path, { cookie: token, document: true })).json();
}

/** What every console page gets: `setup` holds the choices of somebody without a workspace. */
export async function consoleOf(path: string, token: string): Promise<ConsolePage> {
  return consolePage.parse(await pageData(path, token)).console;
}

/** This person's session inside an organization. */
export function inOrganization({ clerkUserId: sub, email }: TestUser, id: string): string {
  return sessionToken({ sub, email, first_name: "Ada", last_name: "Lovelace", o: { id } });
}

/** Every workspace row. */
export async function workspaceRows(): Promise<(typeof workspaces.$inferSelect)[]> {
  return db.select().from(workspaces);
}

/** The organizations this person belongs to in Clerk. */
export async function organizationsOf({ clerkUserId: userId }: TestUser): Promise<unknown[]> {
  return (await clerkDouble.getOrganizationMembershipList({ userId })).data;
}
