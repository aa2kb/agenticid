import { api } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";

/** The workspace address, for agents. */
export const ADDRESS = "/v1/workspace/address";

/** Changes the workspace address as its Admin, confirmed, and returns the status. */
export async function changeAddress(
  { boss }: World,
  currentSlug: string,
  slug: string,
): Promise<number> {
  const reply = await api(boss, "PATCH", ADDRESS, { currentSlug, slug, confirm: true });
  return reply.status;
}
