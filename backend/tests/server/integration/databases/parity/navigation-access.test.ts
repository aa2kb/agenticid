import "./setup";
import { describe, expect, it } from "vitest";

import { consoleDatabases } from "@/server/databases/console";
import { navigationSchema } from "@/server/databases/navigation-schemas";

import { databaseOutput as output } from "../../../../support/database-output";
import { api, seedWorld } from "../../../../support/teams-world";
import type { World } from "../../../../support/teams-world";
import { apiDatabases } from "./api-surface";
import { newDatabase } from "./items-database";
import { seedPeople } from "./people";

/** What the console asks for Eve, acting as Bob. */
async function readInConsole(world: World, userId: string, databaseId: string): Promise<Response> {
  const address = "https://example.com/api/databases/navigation";
  return consoleDatabases(new Request(`${address}?agent=bob&databaseId=${databaseId}`), {
    agentId: world.bob.id,
    userId,
    workspaceId: world.workspaceId,
    workspaceSlug: world.suffix,
    mailDomain: "example.com",
    keyId: "",
    scopes: [],
  });
}

describe("database navigation", () => {
  it("honors the acting agent and console person grant, and checks access again on retry", async () => {
    const world = await seedWorld();
    const { eve } = await seedPeople(world, await seedWorld());
    const id = await newDatabase(world.ann, "Personal");
    const grant = await apiDatabases.grant(world.ann, id, { user: eve, role: "viewer" });
    const shown = await readInConsole(world, eve, id);
    expect(shown.headers.get("server-timing")).toMatch(/^navigation;dur=/);
    expect(shown.headers.get("cache-control")).toContain("no-store");
    expect(navigationSchema.parse(await shown.json()).databases[0]?.id).toBe(id);
    const asBob = await apiDatabases.navigation(world.bob, { databaseId: id });
    expect(asBob.code).toBe("not_found");
    const asBoss = await api(world.boss, "GET", "/v1/databases/navigation?agent=ann");
    expect(output.navigation(asBoss).databases[0]?.id).toBe(id);
    await apiDatabases.revoke(world.ann, [id, output.grant(grant).id]);
    expect((await readInConsole(world, eve, id)).status).toBe(404);
  });
});
