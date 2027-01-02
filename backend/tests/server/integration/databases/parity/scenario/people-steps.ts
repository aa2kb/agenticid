import { expect } from "vitest";

import { databaseOutput as output } from "../../../../../support/database-output";
import { seedWorld } from "../../../../../support/teams-world";
import type { DatabaseItemPlace, GrantIn } from "../databases-surface";
import { seedPeople } from "../people";
import type { People } from "../people";
import type { Stage } from "./stage";

async function refusePeople(stage: Stage, people: People): Promise<void> {
  const { surface, world, id, run } = stage;
  const { ann, cy } = world;
  const role = "viewer";
  const refused: readonly [step: string, grant: GrantIn][] = [
    ["denied: a person who is not a member", { user: people.gus, role }],
    ["denied: a member of another workspace", { user: people.hal, role }],
    ["denied: an unknown person", { user: "us_missing_person", role }],
  ];
  for (const [step, grant] of refused) {
    await run(step, surface.grant(ann, id, grant), "invalid_subject");
  }
  await run(
    "denied: a stranger shares with a person",
    surface.grant(cy, id, { user: people.eve, role }),
    "not_found",
  );
  await run(
    "denied: unknown role for a person",
    surface.grant(ann, id, { user: people.eve, role: "admin" }),
    "invalid_request",
  );
}

/** Returns Eve's grant. */
async function grantPeople(stage: Stage, { eve, fay }: People): Promise<DatabaseItemPlace> {
  const { surface, world, id, run } = stage;
  const { ann } = world;
  const viewer = { user: eve, role: "viewer" };
  const granted = output.grant(await run("grant a person", surface.grant(ann, id, viewer)));
  expect(granted.subject).toMatchObject({
    type: "user",
    id: eve,
    name: "Eve Stone",
    email: `eve.${world.suffix}@example.com`,
  });
  await run(
    "grant a person without a last name",
    surface.grant(ann, id, { user: fay, role: "commenter" }),
  );
  const again = await run(
    "change a person's role by granting again",
    surface.grant(ann, id, { user: eve, role: "editor" }),
  );
  expect(output.grant(again).id).toBe(granted.id);
  return [id, granted.id];
}

/** Sharing with people of the workspace. Returns Eve's grant. */
export async function peopleSteps(stage: Stage): Promise<DatabaseItemPlace> {
  const { surface, world, id, run } = stage;
  const people = await seedPeople(world, await seedWorld());
  const candidates = output.candidates(
    await run("candidates with people and the workspace", surface.candidates(world.ann, id)),
  );
  expect(candidates.people.map((person) => person.id)).toEqual([people.eve, people.fay]);
  expect(candidates.workspace).toMatchObject({ id: world.workspaceId });
  await refusePeople(stage, people);
  return grantPeople(stage, people);
}
