/** An agent's profile: what each viewer may see of its email, files and team actions, and who may change its avatar. */
import "./setup";
import { agents, auditLog } from "@schema";
import { expect, it } from "vitest";
import { db, eq } from "void/db";

import { api, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { checkProfile } from "./check-profile";
import { driveGrants } from "./drive-grants";
import { joinTeam } from "./join-team";
import { read } from "./response";
import { seedMessage } from "./seed-message";
import { sharedDrive } from "./shared-drive";
import type { Surface } from "./surface";
import { surfaces } from "./surfaces";
import { uploadFile } from "./upload-file";

type Seen = { files: number; email: number; viewEmail: boolean; editAvatar: boolean };

/** How much of Ann's activity somebody sees, and what they may do with her profile. */
async function seenBy(surface: Surface, who: Person): Promise<Seen> {
  const { viewEmail, editAvatar } = read.can(await surface.profile(who, "ann"));
  const files = read.events(await surface.agentActivity(who, "ann", { type: "file" }));
  const email = read.events(await surface.agentActivity(who, "ann", { type: "email" }));
  return { files: files.length, email: email.length, viewEmail, editAvatar };
}

it.each(surfaces)("shows authorized email, files and team actions ($name)", async (surface) => {
  const world = await seedWorld();
  const { ann, bob } = world;
  await seedMessage(world);
  const team = read.team(await surface.createTeam(ann, { name: "Research" })).id;
  await surface.invite(ann, team, { agent: bob.slug });
  await sharedDrive(ann, "Shared");
  const mine = read.privateDrive(await api(ann, "GET", "/v1/drives"));
  await uploadFile(ann, mine, "secret.txt");
  const feed = read.events(await surface.activity(ann, team));
  expect(feed.map(({ action }) => action)).toEqual(["member_invited", "created"]);
  await checkProfile(surface, world, mine);
});

it.each(surfaces)(
  "lets the agent or an admin save its avatar, nobody else ($name)",
  async (surface) => {
    const { ann, boss, cy } = await seedWorld();
    const shown = async (): Promise<unknown> => read.agent(await surface.profile(cy, "ann")).avatar;
    const saved = await surface.setAvatar(ann, "ann", { shape: "star", color: "blue" });
    expect(read.avatar(saved)).toMatchObject({ shape: "star", color: "blue" });
    expect(await shown()).toMatchObject({ shape: "star", color: "blue" });
    expect((await surface.setAvatar(cy, "ann", { shape: "ripple" })).code).toBe("forbidden");
    expect((await surface.randomizeAvatar(cy, "ann")).code).toBe("forbidden");
    // What is left out keeps its value.
    const relaxed = { shape: "star", eyes: "relaxed", color: "blue" };
    const byAdmin = await surface.setAvatar(boss, "ann", { eyes: "relaxed" });
    expect(read.avatar(byAdmin)).toMatchObject(relaxed);
    expect((await surface.setAvatar(ann, "ann", { shape: "square" })).ok).toBe(false);
    expect(await shown()).toMatchObject(relaxed);
    const rolled = await surface.randomizeAvatar(ann, "ann");
    expect(rolled.ok).toBe(true);
    expect(await shown()).toEqual(read.avatar(rolled));
    const [audited] = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "agent.avatar_changed"));
    expect(audited).toBeDefined();
  },
);

it.each(surfaces)("shows each viewer only what their role allows ($name)", async (surface) => {
  const world = await seedWorld();
  const { ann, bob, boss, suffix } = world;
  await seedMessage(world);
  const team = read.team(await surface.createTeam(ann, { name: "Research" })).id;
  await joinTeam(surface, { team, by: ann, person: bob });
  await sharedDrive(ann);
  await uploadFile(ann, read.privateDrive(await api(ann, "GET", "/v1/drives")), "secret.txt");
  const everything = { files: 2, email: 1, viewEmail: true, editAvatar: true };
  expect(await seenBy(surface, ann)).toEqual(everything);
  expect(await seenBy(surface, boss)).toEqual(everything);
  // The same manager key after Admin removal retains its shared activity but loses private mail and files.
  await db.update(agents).set({ role: "agent" }).where(eq(agents.id, boss.id));
  expect(await seenBy(surface, boss)).toMatchObject({ files: 1, email: 0, viewEmail: false });
  // A teammate who is not on the Shared Drive sees neither mail nor files; sharing a team is not access.
  const nothing = { files: 0, email: 0, viewEmail: false, editAvatar: false };
  expect(await seenBy(surface, bob)).toEqual(nothing);
  expect((await surface.event(bob, "ann", `email:msg_${suffix}`)).code).toBe("not_found");
});

it.each(surfaces)("shows files as far as the drive is shared ($name)", async (surface) => {
  const world = await seedWorld();
  const { allAgents, ann, bob, cy } = world;
  await seedMessage(world);
  const team = read.team(await surface.createTeam(ann, { name: "Research" })).id;
  await joinTeam(surface, { team, by: ann, person: bob });
  const drive = await sharedDrive(ann);
  await uploadFile(ann, read.privateDrive(await api(ann, "GET", "/v1/drives")), "secret.txt");
  const { grant, revoke } = driveGrants(surface, drive);

  // Shared with the team: its members now see the Shared Drive's files, still no mail and no private file.
  await grant(ann, { team }, "viewer");
  expect(await seenBy(surface, bob)).toMatchObject({ files: 1, email: 0 });
  expect(await seenBy(surface, cy)).toMatchObject({ files: 0, email: 0 });
  const [file] = read.events(await surface.agentActivity(bob, "ann", { type: "file" }));
  if (!file) throw new Error("Expected a visible file event");
  expect(JSON.stringify(file)).not.toContain("secret.txt");
  expect((await surface.event(bob, "ann", file.id)).ok).toBe(true);
  expect((await surface.event(cy, "ann", file.id)).ok).toBe(false);
  // Shared with All Agents: everybody sees it, and revoking takes it away again.
  await grant(ann, { team: allAgents }, "viewer");
  expect(await seenBy(surface, cy)).toMatchObject({ files: 1, email: 0 });
  expect((await surface.event(cy, "ann", file.id)).ok).toBe(true);
  expect((await revoke(ann, allAgents)).ok).toBe(true);
  expect(await seenBy(surface, cy)).toMatchObject({ files: 0, email: 0 });
  expect(await seenBy(surface, bob)).toMatchObject({ files: 1 }); // the team grant is independent
  expect((await surface.event(cy, "ann", file.id)).ok).toBe(false);
});
