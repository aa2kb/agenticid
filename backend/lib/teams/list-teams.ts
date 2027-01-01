import { agentTeams } from "@schema";
import { asc, eq } from "void/db";

import { db } from "@/server/database";

import type { Caller } from "./caller";
import { describeTeams } from "./describe-teams";
import { ensureAllAgents } from "./ensure-all-agents";
import { pageOf } from "./page-of";
import type { TeamInfo } from "./team-info";

type TeamQuery = {
  q?: string | undefined;
  status?: "active" | "archived" | "all" | undefined;
  mine?: boolean | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

/** Agents see only the teams they belong to, whatever they filter by. */
const maySee = (caller: Caller, team: TeamInfo): boolean => caller.readAll || team.role !== null;

function matches(team: TeamInfo, query: TeamQuery): boolean {
  const status = query.status ?? "active";
  if (status !== "all" && team.status !== status) return false;
  if (query.mine && team.role === null) return false;
  const text = query.q?.trim().toLowerCase() ?? "";
  return team.name.toLowerCase().includes(text) || team.description.toLowerCase().includes(text);
}

const defaultFirst = (left: TeamInfo, right: TeamInfo): number =>
  Number(right.default) - Number(left.default) || left.name.localeCompare(right.name);

/** The directory the caller may see: All Agents first (Default), then by name. Agents see their own teams; admins see all. */
export async function listTeams(
  caller: Caller,
  query: TeamQuery,
): Promise<{ teams: TeamInfo[]; next: string | null; total: number }> {
  await ensureAllAgents(caller.workspaceId);
  const rows = await db
    .select()
    .from(agentTeams)
    .where(eq(agentTeams.workspaceId, caller.workspaceId))
    .orderBy(asc(agentTeams.name), asc(agentTeams.id));
  const described = await describeTeams(caller, rows);
  const visible = described
    .filter((team) => maySee(caller, team) && matches(team, query))
    .toSorted(defaultFirst);
  const { items, next } = pageOf(visible, query);
  return { teams: items, next, total: visible.length };
}
