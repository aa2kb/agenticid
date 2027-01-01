import { notFound } from "../api/not-found";
import { request } from "../api/request";
import type { Context } from "../types";

const MOST = 100;

/** Finds a team by its id (tm_…) or by its exact name. */
export async function findTeamId(context: Context, reference: string): Promise<string> {
  if (reference.startsWith("tm_")) return reference;
  const { teams } = await request(context, "GET /v1/teams", {
    query: { q: reference, status: "all", limit: MOST },
  });
  const name = reference.toLowerCase();
  const [found, ...others] = teams.filter((team) => team.name.toLowerCase() === name);
  if (found && others.length === 0) return found.id;
  throw notFound(`No single team named "${reference}" (use its id, which starts with tm_)`);
}
