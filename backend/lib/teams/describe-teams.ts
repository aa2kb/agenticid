import { abilities } from "./abilities";
import type { Caller } from "./caller";
import type { TeamInfo } from "./team-info";
import { teamPeople } from "./team-people";
import type { TeamPeople } from "./team-people";
import type { TeamRow } from "./team-row";

function describeTeam(caller: Caller, team: TeamRow, people: TeamPeople): TeamInfo {
  const automatic = team.kind === "all_agents";
  const owner = people.ownerOf(team);
  const role = people.roleIn(team);
  return {
    id: team.id,
    name: team.name,
    description: team.description,
    kind: team.kind,
    default: automatic,
    automatic,
    status: team.status,
    memberCount: people.memberCount(team),
    owner: owner
      ? { avatar: owner.avatar, id: owner.id, slug: owner.slug, name: owner.displayName }
      : null,
    role,
    can: abilities(team, { role, admin: caller.admin, readAll: caller.readAll }),
    createdAt: team.createdAt.toISOString(),
    updatedAt: team.updatedAt.toISOString(),
    archivedAt: team.archivedAt ? team.archivedAt.toISOString() : null,
  };
}

/** Team rows as the caller sees them: counts, owner, the caller's role and what they may do. */
export async function describeTeams(caller: Caller, teams: TeamRow[]): Promise<TeamInfo[]> {
  if (teams.length === 0) return [];
  const people = await teamPeople(caller, teams);
  return teams.map((team) => describeTeam(caller, team, people));
}
