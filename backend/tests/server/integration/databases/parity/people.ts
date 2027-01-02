import { users, workspaces } from "@schema";
import { db, eq } from "void/db";

import type { World } from "../../../../support/teams-world";

/** The user ids of the people of the sharing tests. */
export type People = { eve: string; fay: string; gus: string; hal: string };
type NewPerson = { slug: string; firstName: string; lastName: string; clerkUserId: string };

async function addPerson({ suffix }: World, { slug, ...person }: NewPerson): Promise<string> {
  const id = `us_${suffix}_${slug}`;
  const now = new Date();
  const email = `${slug}.${suffix}@example.com`;
  await db.insert(users).values({ id, email, ...person, createdAt: now, updatedAt: now });
  return id;
}

/** Connects a workspace to its organization: support/members.ts answers everyone whose Clerk id starts like `memberId`. */
async function connectOrganization({ suffix, workspaceId }: World): Promise<void> {
  await db
    .update(workspaces)
    .set({ clerkOrgId: `org_${suffix}` })
    .where(eq(workspaces.id, workspaceId));
}

const memberId = (world: World, slug: string): string => `user_${world.suffix}_${slug}`;

/**
 * People for the sharing tests: Eve and Fay are members of the workspace's organization and have signed in (a `users` row),
 * Gus has signed in but is not a member, Hal is a member of another workspace.
 */
export async function seedPeople(world: World, other: World): Promise<People> {
  await connectOrganization(world);
  await connectOrganization(other);
  const eve = { slug: "eve", firstName: "Eve", lastName: "Stone" };
  const fay = { slug: "fay", firstName: "Fay", lastName: "" };
  const gus = { slug: "gus", firstName: "Gus", lastName: "Outsider" };
  const hal = { slug: "hal", firstName: "Hal", lastName: "Elsewhere" };
  return {
    eve: await addPerson(world, { ...eve, clerkUserId: memberId(world, "eve") }),
    fay: await addPerson(world, { ...fay, clerkUserId: memberId(world, "fay") }),
    gus: await addPerson(world, { ...gus, clerkUserId: `user_outside_${world.suffix}` }),
    hal: await addPerson(other, { ...hal, clerkUserId: memberId(other, "hal") }),
  };
}
