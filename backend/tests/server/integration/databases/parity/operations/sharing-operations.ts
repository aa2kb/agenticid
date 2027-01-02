import { databaseOutput as output } from "../../../../../support/database-output";
import { api } from "../../../../../support/teams-world";
import type { RoleMatrix } from "../role-matrix";
import type { Operation } from "./operation";

async function editorsGrant({ url, people }: RoleMatrix): Promise<string | undefined> {
  const grants = output.grants(await api(people.owner, "GET", `${url}/grants`));
  return grants.find(({ subject }) => subject.name.toLowerCase() === "dee")?.id;
}

/** What only an Owner may do with who has access. */
export const SHARING_OPERATIONS: readonly Operation[] = [
  {
    name: "GET grants",
    min: "owner",
    run: (actor, { url }) => api(actor, "GET", `${url}/grants`),
  },
  {
    name: "GET candidates",
    min: "owner",
    run: (actor, { url }) => api(actor, "GET", `${url}/candidates`),
  },
  {
    name: "POST grant",
    min: "owner",
    run: (actor, { url }) => {
      const grant = { subjectType: "agent", subjectId: actor.id, role: "owner" };
      return api(actor, "POST", `${url}/grants`, grant);
    },
  },
  {
    name: "PATCH grant",
    min: "owner",
    run: async (actor, matrix) => {
      const grant = (await editorsGrant(matrix)) ?? "dg_none";
      return api(actor, "PATCH", `${matrix.url}/grants/${grant}`, { role: "editor" });
    },
  },
  {
    name: "DELETE grant",
    min: "owner",
    run: async (actor, { url, people, world }) => {
      const grant = { subjectType: "team", subjectId: world.allAgents, role: "viewer" };
      const made = await api(people.owner, "POST", `${url}/grants`, grant);
      return api(actor, "DELETE", `${url}/grants/${output.grant(made).id}`);
    },
  },
];
