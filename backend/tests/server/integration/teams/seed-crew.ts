import { seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { joinTeam } from "./join-team";
import { read } from "./response";
import { viaApi as surface } from "./via-api";

export type Crew = World & { team: string; invitation: string };

/** A team with Ann as owner, Bob as manager, Cy as member and a pending invitation for Dee; Boss is a workspace admin. */
export async function seedCrew(): Promise<Crew> {
  const world = await seedWorld();
  const { ann, bob, cy, dee } = world;
  const team = read.team(await surface.createTeam(ann, { name: "Research" })).id;
  await joinTeam(surface, { team, by: ann, person: bob });
  await joinTeam(surface, { team, by: ann, person: cy });
  await surface.setRole(ann, team, { agent: bob.slug, role: "manager" });
  const invitation = read.invitation(await surface.invite(ann, team, { agent: dee.slug })).id;
  return { ...world, team, invitation };
}
