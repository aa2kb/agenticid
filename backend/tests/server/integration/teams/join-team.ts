import type { Person } from "../../../support/teams-world";
import { read } from "./response";
import type { Surface } from "./surface";

type Joining = { team: string; by: Person; person: Person };

/** Invites a person and accepts for them, over the interface the scenario runs on. */
export async function joinTeam(surface: Surface, { team, by, person }: Joining): Promise<void> {
  const invited = await surface.invite(by, team, { agent: person.slug });
  const accepted = await surface.answer(person, "accept", read.invitation(invited).id);
  if (!accepted.ok) throw new Error(`${person.slug} could not join: ${accepted.code}`);
}
