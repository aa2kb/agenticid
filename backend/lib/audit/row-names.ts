import { agents, messages, users, workspaces } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

/** Ids with the name to show for each. */
export type Names = ReadonlyMap<string, string>;

const SUBJECT_MAX = 60;

const shortSubject = (subject: string): string =>
  subject.length > SUBJECT_MAX ? `${subject.slice(0, SUBJECT_MAX)}…` : subject;

async function agentNames(workspaceId: string, ids: string[]): Promise<Names> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: agents.id, name: agents.displayName })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, ids)));
  return new Map(rows.map((row) => [row.id, row.name]));
}

async function peopleNames(ids: string[]): Promise<Names> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: users.id, email: users.email, first: users.firstName, last: users.lastName })
    .from(users)
    .where(inArray(users.id, ids));
  return new Map(rows.map((row) => [row.id, `${row.first} ${row.last}`.trim() || row.email]));
}

async function messageSubjects(workspaceId: string, ids: string[]): Promise<Names> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: messages.id, subject: messages.subject })
    .from(messages)
    .where(and(eq(messages.workspaceId, workspaceId), inArray(messages.id, ids)));
  return new Map(rows.map((row) => [row.id, shortSubject(row.subject)]));
}

async function workspaceName(workspaceId: string): Promise<Names> {
  const rows = await db
    .select({ name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  return new Map(rows.map((row) => [workspaceId, row.name]));
}

type Ids = Record<"agents" | "people" | "messages", string[]>;

/** The names of these agents, people and messages, and of the workspace itself. */
export async function rowNames(
  workspaceId: string,
  ids: Ids,
): Promise<{ agents: Names; others: Names }> {
  const [found, people, subjects, workspace] = await Promise.all([
    agentNames(workspaceId, ids.agents),
    peopleNames(ids.people),
    messageSubjects(workspaceId, ids.messages),
    workspaceName(workspaceId),
  ]);
  return { agents: found, others: new Map([...people, ...subjects, ...workspace]) };
}
