import { agents, agentTeams, users } from "@schema";
import { and, eq, inArray, isNull } from "void/db";

import { db } from "@/server/database";

import { personName } from "../repos/person-name";
import type { Who } from "./access";
import type { GrantInfo, GrantRow, GrantSubject } from "./grant-info";
import { workspaceName } from "./workspace-name";

type Subjects = ReadonlyMap<string, GrantSubject>;

const byId = (subjects: GrantSubject[]): Subjects =>
  new Map(subjects.map((subject) => [subject.id, subject]));

async function loadAgents({ workspaceId }: Who): Promise<Subjects> {
  const rows = await db
    .select({ id: agents.id, name: agents.displayName })
    .from(agents)
    .where(eq(agents.workspaceId, workspaceId));
  return byId(rows.map((row) => ({ type: "agent", ...row })));
}

async function loadTeams({ workspaceId }: Who): Promise<Subjects> {
  const { id, kind, name, status } = agentTeams;
  const rows = await db
    .select({ id, kind, name, status })
    .from(agentTeams)
    .where(eq(agentTeams.workspaceId, workspaceId));
  return byId(
    rows.map((row) => ({
      type: "team",
      id: row.id,
      name: row.name,
      kind: row.kind,
      archived: row.status === "archived",
    })),
  );
}

async function loadPeople(grants: readonly GrantRow[]): Promise<Subjects> {
  const personal = grants.filter(({ subjectType }) => subjectType === "user");
  if (personal.length === 0) return new Map();
  const ids = personal.map(({ subjectId }) => subjectId);
  const rows = await db
    .select({ id: users.id, email: users.email, first: users.firstName, last: users.lastName })
    .from(users)
    .where(and(isNull(users.deletedAt), inArray(users.id, ids)));
  return byId(
    rows.map((row) => ({
      type: "user",
      id: row.id,
      name: personName(row),
      email: row.email,
    })),
  );
}

/** Grants of people who are gone are left out; a grant of any other unknown subject is shown without a name. */
function findSubject(
  { subjectId: id, subjectType: type }: GrantRow,
  subjects: Subjects,
): GrantSubject | undefined {
  const known = subjects.get(id);
  if (known || type === "user") return known;
  const details = type === "team" ? { kind: "custom" as const, archived: false } : {};
  return { type, id, name: "", ...details };
}

/** Grants as the API shows them, with the names of who they are for. */
export async function presentGrants(who: Who, grants: readonly GrantRow[]): Promise<GrantInfo[]> {
  const { workspaceId: id } = who;
  const [known, teams, people, name] = await Promise.all([
    loadAgents(who),
    loadTeams(who),
    loadPeople(grants),
    workspaceName(id),
  ]);
  const workspace: GrantSubject = { type: "workspace", id, name };
  const subjects = new Map([...known, ...teams, ...people, [id, workspace]]);
  return grants.flatMap((grant) => {
    const subject = findSubject(grant, subjects);
    if (!subject) return [];
    const createdAt = grant.createdAt.getTime();
    const updatedAt = grant.updatedAt.getTime();
    return { id: grant.id, subject, role: grant.role, createdAt, updatedAt };
  });
}
