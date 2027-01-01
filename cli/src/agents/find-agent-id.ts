import { notFound } from "../api/not-found";
import { request } from "../api/request";
import type { Context } from "../types";

const MOST = 200;

/** Finds an agent by its id (ag_…), slug or address. */
export async function findAgentId(context: Context, reference: string): Promise<string> {
  if (reference.startsWith("ag_")) return reference;
  const [slug] = reference.split(/[.@]/u);
  const { agents } = await request(context, "GET /v1/agents", { query: { q: slug, limit: MOST } });
  const found = agents.find((agent) => agent.slug === reference || agent.address === reference);
  if (found) return found.id;
  throw notFound(`No agent "${reference}" in your workspace`);
}
