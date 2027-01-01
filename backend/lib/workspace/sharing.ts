import { z } from "@hono/zod-openapi";
import { agents, agentTeams, databaseGrants, driveGrants, repoGrants, users } from "@schema";
import type { SQL } from "drizzle-orm";
import { and, isNull, asc, eq, inArray, sql } from "void/db";

import { isColor, isEyes, isShape } from "@/lib/agent/avatar";
import type { Avatar } from "@/lib/agent/avatar";
import { db } from "@/server/database";

import { avatarSchema } from "../api/schemas";

export const principal = z
  .object({
    type: z.enum(["agent", "user", "team", "workspace"]),
    id: z.string(),
    name: z.string(),
    avatar: avatarSchema.nullable(),
  })
  .openapi("WorkspacePrincipal");
export const sharingSchema = z
  .object({
    shared: z.boolean(),
    owner: principal,
    members: z.array(principal),
    overflow: z.number(),
  })
  .openapi("SharingSummary");
export type Principal = z.infer<typeof principal>;
type Identity = Pick<Principal, "id" | "type"> & { name?: string };

export const avatarColumn =
  sql<string>`json_build_object('shape', ${agents.avatarShape}, 'eyes', ${agents.avatarEyes}, 'color', ${agents.avatarColor})::text`.mapWith(
    (value: string): Avatar => {
      const { shape, eyes, color } = JSON.parse(value);
      return {
        shape: isShape(shape) ? shape : "cloud",
        eyes: isEyes(eyes) ? eyes : "round",
        color: isColor(color) ? color : "blue",
      };
    },
  );

// Use one JSON parameter for each set so long inventories stay within the D1 binding limit.
const idsOf = (ids: string[]): SQL =>
  sql`(select value from jsonb_array_elements_text(${JSON.stringify([...new Set(ids)])}::jsonb))`;

export async function owners(workspaceId: string, ids: string[]) {
  if (ids.length === 0) return new Map<string, Principal>();
  const rows = await db
    .select({ id: agents.id, name: agents.displayName, avatar: avatarColumn })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, idsOf(ids))));
  return new Map<string, Principal>(rows.map((a) => [a.id, { type: "agent", ...a }]));
}

type Row = {
  id: string;
  role: string;
  kind?: string;
  owner?: { type?: "agent" | "user"; id: string; name: string };
  creator?: { id: string; name: string };
};
type Kind = "database" | "drive" | "repo";
const sources = {
  database: { grants: databaseGrants, parent: databaseGrants.databaseId },
  drive: { grants: driveGrants, parent: driveGrants.driveId },
  repo: { grants: repoGrants, parent: repoGrants.repoId },
};

/** Only called after the ordinary access-filtered list. Never expose a private grant roster to a reader. */
export async function withSharing<T extends Row>(kind: Kind, workspaceId: string, rows: T[]) {
  if (rows.length === 0) return [];
  const { grants, parent } = sources[kind];
  const visible = rows.map((r) => r.id);
  const admin = new Set(rows.filter((r) => r.role === "owner").map((r) => r.id));
  const subjects = await db
    .select({ parent, type: grants.subjectType, id: grants.subjectId, role: grants.role })
    .from(grants)
    .where(and(eq(grants.workspaceId, workspaceId), inArray(parent, idsOf(visible))))
    .orderBy(asc(grants.createdAt), asc(grants.id));
  const humanIds = subjects.filter((s) => s.type === "user").map((s) => s.id);
  const hidden = new Set(
    humanIds.length > 0
      ? (
          await db
            .select({ id: users.id })
            .from(users)
            .where(and(sql`${users.deletedAt} is not null`, inArray(users.id, idsOf(humanIds))))
        ).map((row) => row.id)
      : [],
  );
  const groups = new Map<string, typeof subjects>();
  for (const item of subjects) {
    if (item.type === "user" && hidden.has(item.id) && item.role !== "owner") continue;
    const group = groups.get(item.parent) ?? [];
    group.push(item);
    groups.set(item.parent, group);
  }
  const lists = rows.map((row) => {
    const group = groups.get(row.id) ?? [];
    const owner: Identity = group.find((g) => g.role === "owner") ?? {
      type: "agent",
      ...(row.owner ?? row.creator!),
    };
    const rest = group.filter((g) => g !== owner);
    const members = admin.has(row.id) ? rest : [];
    return {
      row,
      owner,
      shared: row.kind === "shared" || rest.length > 0 || row.role !== "owner",
      members: members.slice(0, 4),
      overflow: Math.max(0, members.length - 4),
    };
  });
  const needed = lists.flatMap((l) => [l.owner, ...l.members]);
  const ids = (type: Identity["type"]) => needed.filter((i) => i.type === type).map((i) => i.id);
  const [people, teams, humans] = await Promise.all([
    owners(workspaceId, ids("agent")),
    ids("team").length > 0
      ? db
          .select({ id: agentTeams.id, name: agentTeams.name })
          .from(agentTeams)
          .where(
            and(
              eq(agentTeams.workspaceId, workspaceId),
              inArray(agentTeams.id, idsOf(ids("team"))),
            ),
          )
      : [],
    // Only IDs from the granted subjects and authorized repository owners, never a global user directory.
    ids("user").length > 0
      ? db
          .select({
            id: users.id,
            name: sql<string>`trim(${users.firstName} || ' ' || ${users.lastName})`,
          })
          .from(users)
          .where(and(isNull(users.deletedAt), inArray(users.id, idsOf(ids("user")))))
      : [],
  ]);
  for (const t of teams) people.set(t.id, { type: "team", ...t, avatar: null });
  for (const u of humans) {
    people.set(u.id, { type: "user", ...u, name: u.name || "Member", avatar: null });
  }
  const person = ({ type, id, name }: Identity): Principal =>
    people.get(id) ?? {
      type,
      id,
      name: name || (type === "workspace" ? "Everyone" : "Member"),
      avatar: null,
    };
  return lists.map(({ row, owner, shared, members, overflow }) => ({
    ...row,
    sharing: { shared, owner: person(owner), members: members.map(person), overflow },
  }));
}
