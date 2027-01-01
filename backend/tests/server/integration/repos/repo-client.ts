import { z } from "zod";

import type { Person } from "../../../support/teams-world";
import { api as send } from "../../../support/teams-world";

const repository = z.object({ id: z.string(), name: z.string() });

/** Minimum repository data needed by the test Git client. */
export type Repository = z.infer<typeof repository>;

type User = Pick<Person, "key">;

type Reply = { status: number; ok: boolean; code: string | null; data: unknown };

type Access = { subjectType: "agent" | "team"; subjectId: string; role: "read" | "write" };

type Scope = "read" | "write";
const grant = z.object({ id: z.string() });
const issued = z.object({ secret: z.string(), token: grant });
const api = (who: User, method: string, route: string): Promise<Reply> => send(who, method, route);
const newRepo = async (who: User, name: string): Promise<Repository> => {
  const response = await send(who, "POST", "/v1/repos", { name });
  return z.object({ repository }).parse(response.data).repository;
};
const mint = (who: User, id: string, scope: Scope): Promise<Reply> =>
  send(who, "POST", `/v1/repos/${id}/tokens`, { scope });
const issue = async (who: User, id: string, scope: Scope): Promise<z.infer<typeof issued>> =>
  issued.parse((await mint(who, id, scope)).data);
const token = async (who: User, id: string, scope: Scope): Promise<string> =>
  (await issue(who, id, scope)).secret;
const share = async (owner: User, id: string, access: Access): Promise<{ id: string }> => {
  const response = await send(owner, "POST", `/v1/repos/${id}/access`, access);
  return z.object({ grant }).parse(response.data).grant;
};

/** Parse responses consumed by the native Git scenarios. */
export const repoClient = { api, newRepo, mint, token, issue, share } as const;
