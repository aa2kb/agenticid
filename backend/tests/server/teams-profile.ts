import { expect } from "vitest";

import type { Surface } from "../support/teams-surfaces";
import type { World } from "../support/teams-world";
import { read } from "./teams-response";

/** Compare event details and counts as the agent, a colleague, and the administrator. */
export async function checkProfile(surface: Surface, world: World, mine: string): Promise<void> {
  await checkOwnEvents(surface, world);
  // A colleague sees neither the private file nor the mail, and the counts agree with the list.
  const seen = await surface.profile(world.cy, "ann");
  expect(read.counts(seen).email).toBe(0);
  expect(read.counts(seen).files).toBe(0); // colleagues are not members of the shared drive either
  expect(read.can(seen)).toEqual({ editAvatar: false, viewEmail: false });
  expect((await surface.event(world.cy, "ann", `email:msg_${world.suffix}`)).code).toBe(
    "not_found",
  );
  expect((await surface.event(world.cy, "ann", `file:${mine}:created`)).ok).toBe(false);
  expect(read.events(await surface.agentActivity(world.cy, "ann", { type: "email" }))).toHaveLength(
    0,
  );
  // The explicit Admin role can read the selected agent’s mail, shared and private files.
  const admin = await surface.profile(world.boss, "ann");
  expect(read.counts(admin)).toMatchObject({ email: 1, files: 2 });
  expect(read.can(admin).viewEmail).toBe(true);
}

async function checkOwnEvents(surface: Surface, world: World): Promise<void> {
  // The agent itself sees everything, with details and source links.
  const own = await surface.profile(world.ann, "ann");
  expect(read.counts(own)).toMatchObject({ email: 1, files: 2, teams: 2 });
  expect(read.can(own)).toEqual({ editAvatar: true, viewEmail: true });
  const mail = await surface.agentActivity(world.ann, "ann", { type: "email" });
  expect(read.events(mail)).toHaveLength(1);
  const detail = await surface.event(world.ann, "ann", `email:msg_${world.suffix}`);
  expect(read.event(detail)).toMatchObject({
    type: "email",
    action: "received",
    source: `/v1/me/messages/msg_${world.suffix}`,
    detail: { subject: "Invoice 1042", from: "x@example.com" },
  });
  expect(
    read
      .events(await surface.agentActivity(world.ann, "ann", { type: "team" }))
      .map((e) => e.action)
      .toSorted(),
  ).toEqual(["created", "member_invited"]);
  const all = await surface.agentActivity(world.ann, "ann");
  expect(read.events(all)).toHaveLength(read.counts(own).all);
  const first = await surface.agentActivity(world.ann, "ann", { limit: 2 });
  const second = await surface.agentActivity(world.ann, "ann", {
    limit: 2,
    cursor: read.cursor(first),
  });
  expect([...read.events(first), ...read.events(second)].map((e) => e.id)).toEqual(
    read
      .events(all)
      .slice(0, 4)
      .map((e) => e.id),
  );
}
