import "./setup";
import { describe, expect, it } from "vitest";

import { databaseOutput as output } from "../../../../support/database-output";
import { api, cli, seedWorld } from "../../../../support/teams-world";
import type { World } from "../../../../support/teams-world";
import { databasesCli, databasesText } from "./databases-cli";
import { newDatabase } from "./items-database";
import { seedPeople } from "./people";
import type { People } from "./people";

/** A database Ann shares from the command line, with people of her workspace and of another one. */
type Sharing = { world: World; other: World; people: People; id: string };

/** A person by email or id, and the whole workspace. */
async function checkSharing({ world, people, id }: Sharing): Promise<void> {
  const grant = `grants grant ${id}`;
  const eve = `EVE.${world.suffix}@Example.com`;
  const byEmail = await databasesCli(world.ann, `${grant} --user ${eve} --role viewer`);
  expect(output.grant(byEmail)).toMatchObject({
    role: "viewer",
    subject: { type: "user", id: people.eve, name: "Eve Stone" },
  });
  const byId = await databasesCli(world.ann, `${grant} --user ${people.fay} --role commenter`);
  const email = `fay.${world.suffix}@example.com`;
  expect(output.grant(byId).subject).toMatchObject({ type: "user", id: people.fay, email });
  const whole = await databasesCli(world.ann, `${grant} --workspace --role viewer`);
  const workspace = { type: "workspace", id: world.workspaceId };
  expect(output.grant(whole).subject).toMatchObject(workspace);
}

/** A person who has signed in but is not a member, a member of another workspace and an unknown email are refused. */
async function checkStrangersRefused({ world, other, people, id }: Sharing): Promise<void> {
  const grant = (user: string): ReturnType<typeof cli> =>
    databasesCli(world.ann, `grants grant ${id} --user ${user} --role viewer`);
  const serve = (subjectType: string, subjectId: string): ReturnType<typeof api> =>
    api(world.ann, "POST", `/v1/databases/${id}/grants`, {
      subjectType,
      subjectId,
      role: "viewer",
    });
  const unknown = { ok: false, code: "not_found", exit: 3 };
  const stranger = await grant(`gus.${world.suffix}@example.com`);
  expect(stranger).toMatchObject(unknown);
  expect(output.message(stranger)).toMatch(/members of this workspace who have signed in/i);
  expect(await grant("nobody@example.com")).toMatchObject(unknown);
  const sentId = await grant(people.gus);
  const servedId = await serve("user", people.gus);
  expect(sentId).toMatchObject({ ok: false, code: "invalid_subject", exit: 3 });
  expect(output.message(sentId)).toBe(output.message(servedId));
  // The API refuses a workspace id that is not this one; the CLI always sends this workspace's own id.
  expect((await serve("workspace", other.workspaceId)).code).toBe("invalid_subject");
  expect((await serve("user", people.hal)).code).toBe("invalid_subject");
}

/** The candidates list people and the workspace, and the plain text output shows them. */
async function checkWhoIsListed({ world, people, id }: Sharing): Promise<void> {
  const email = (slug: string): string => `${slug}.${world.suffix}@example.com`;
  const candidates = output.candidates(await databasesCli(world.ann, `candidates ${id}`));
  expect(candidates.people).toEqual([
    { id: people.eve, name: "Eve Stone", email: email("eve") },
    { id: people.fay, name: "Fay", email: email("fay") },
  ]);
  expect(candidates.workspace).toMatchObject({ id: world.workspaceId });
  const grantsText = await databasesText(world.ann, `grants list ${id}`);
  expect(grantsText).toContain(`Eve Stone <${email("eve")}>`);
  expect(grantsText).toMatch(/workspace\s.*every agent and every member/);
  const candidatesText = await databasesText(world.ann, `candidates ${id}`);
  expect(candidatesText).toContain(email("eve"));
  expect(candidatesText).toMatch(/workspace/);
}

describe("the CLI on its own", () => {
  it("shares with a person by id or email and with the workspace, with clear errors", async () => {
    const world = await seedWorld();
    const other = await seedWorld();
    const people = await seedPeople(world, other);
    const sharing = { world, other, people, id: await newDatabase(world.ann, "People") };
    await checkSharing(sharing);
    await checkStrangersRefused(sharing);
    // Exactly one subject flag.
    for (const second of ["--workspace", "--agent bob"]) {
      const line = `grants grant ${sharing.id} --user ${people.eve} ${second} --role viewer`;
      expect(await databasesCli(world.ann, line)).toMatchObject({ ok: false, exit: 1 });
    }
    await checkWhoIsListed(sharing);
  });

  it("shares by agent slug and by team name, and shows databases in the agent's activity feed", async () => {
    const world = await seedWorld();
    const id = await newDatabase(world.ann, "Shared");
    const bySlug = await databasesCli(world.ann, `grants grant ${id} --agent bob --role viewer`);
    expect(output.grant(bySlug)).toMatchObject({ role: "viewer", subject: { id: world.bob.id } });
    const crew = output.team(await api(world.ann, "POST", "/v1/teams", { name: "Crew" })).id;
    const byName = await databasesCli(world.ann, `grants grant ${id} --team Crew --role commenter`);
    expect(output.grant(byName)).toMatchObject({ role: "commenter", subject: { id: crew } });
    const feed = await cli(world.ann, "agents", "activity", "ann", "--type", "database");
    expect(feed.ok).toBe(true);
    const { events } = output.feed(feed);
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((event) => event.type === "database")).toBe(true);
    const profile = await cli(world.ann, "agents", "profile", "ann");
    expect(output.profile(profile).counts.databases).toBeGreaterThan(0);
  });
});
