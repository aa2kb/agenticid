import type { Caller } from "../caller";
import { openTeam } from "../open-team";
import { pageOf } from "../page-of";
import type { MemberInfo } from "./member-info";
import { roster } from "./roster";

type MemberQuery = {
  q?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

/** A team's roster, for everyone who may see the team; `q` looks in names, slugs and titles. */
export async function listMembers(
  caller: Caller,
  teamId: string,
  query: MemberQuery,
): Promise<{ members: MemberInfo[]; next: string | null; total: number }> {
  const { team } = await openTeam(caller, teamId);
  const text = query.q?.trim().toLowerCase() ?? "";
  const everyone = await roster(team);
  const kept = everyone.filter(
    ({ name, slug, title }) =>
      name.toLowerCase().includes(text) ||
      slug.includes(text) ||
      title.toLowerCase().includes(text),
  );
  const { items, next } = pageOf(kept, query);
  return { members: items, next, total: kept.length };
}
