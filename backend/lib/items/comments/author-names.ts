import { users } from "@schema";
import { inArray } from "void/db";

import { db } from "@/server/database";

import { agentsById } from "../../teams/agents-by-id";
import type { StoredComment } from "./item-comment";

const MEMBER = "Workspace member";

/** The names of people, by their id. */
async function memberNames(ids: string[]): Promise<[string, string][]> {
  if (ids.length === 0) return [];
  const found = await db
    .select({ id: users.id, first: users.firstName, last: users.lastName })
    .from(users)
    .where(inArray(users.id, ids));
  return found.map(({ id, first, last }) => [id, `${first} ${last}`.trim() || MEMBER]);
}

/** Who wrote these comments: the function gives the name of each one's author. */
export async function authorNames(
  workspaceId: string,
  comments: readonly StoredComment[],
): Promise<(comment: StoredComment) => string> {
  const idsOf = (type: "agent" | "member"): string[] => {
    const written = comments.filter(({ author }) => author.type === type);
    return [...new Set(written.map(({ author }) => author.id))];
  };
  const agents = await agentsById(workspaceId, idsOf("agent"));
  const members = new Map(await memberNames(idsOf("member")));
  return ({ author }) =>
    author.type === "agent"
      ? (agents.get(author.id)?.displayName ?? "Unknown agent")
      : (members.get(author.id) ?? MEMBER);
}
