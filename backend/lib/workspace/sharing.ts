import { z } from "@hono/zod-openapi";
import { agents } from "@schema";
import { and, eq, inArray, sql } from "void/db";

import type { Avatar } from "@/lib/agent/avatar";
import { isColor } from "@/lib/agent/is-color";
import { isEyes } from "@/lib/agent/is-eyes";
import { isShape } from "@/lib/agent/is-shape";
import { db } from "@/server/database";

import { avatarSchema } from "../api/schemas";
import { idsOf } from "./sharing/ids-of";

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
export type Sharing = z.infer<typeof sharingSchema>;

const part = z
  .string()
  .nullable()
  .transform((value) => value ?? "");
const storedAvatar = z.object({ shape: part, eyes: part, color: part });

/** An agent's avatar as one column, with the default for each part it does not know. */
export const avatarColumn =
  sql<string>`json_build_object('shape', ${agents.avatarShape}, 'eyes', ${agents.avatarEyes}, 'color', ${agents.avatarColor})::text`.mapWith(
    (value: string): Avatar => {
      const { shape, eyes, color } = storedAvatar.parse(JSON.parse(value));
      return {
        shape: isShape(shape) ? shape : "cloud",
        eyes: isEyes(eyes) ? eyes : "round",
        color: isColor(color) ? color : "blue",
      };
    },
  );

/** The agents of a workspace that own something, by ID. */
export async function owners(workspaceId: string, ids: string[]): Promise<Map<string, Principal>> {
  if (ids.length === 0) return new Map<string, Principal>();
  const rows = await db
    .select({ id: agents.id, name: agents.displayName, avatar: avatarColumn })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, idsOf(ids))));
  return new Map<string, Principal>(rows.map((agent) => [agent.id, { type: "agent", ...agent }]));
}
