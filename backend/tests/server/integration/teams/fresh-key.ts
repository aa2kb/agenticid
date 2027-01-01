import { api } from "../../../support/teams-world";
import type { Person, World } from "../../../support/teams-world";
import { read } from "./response";

/** The agent with a new key, issued by the manager key (the agent's other keys keep working). */
export async function freshKey(world: World, agent: Person): Promise<Person> {
  const issued = await api(world.boss, "POST", `/v1/agents/${agent.id}/keys`);
  return { ...agent, key: read.key(issued) };
}
