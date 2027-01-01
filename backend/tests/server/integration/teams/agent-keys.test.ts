/** A key issued for another agent: by a manager key only, the same through the API and the CLI. */
import "./setup";
import { expect, it } from "vitest";

import { api, cli, seedWorld } from "../../../support/teams-world";
import { read } from "./response";

it("adds a working key through the API and the CLI, and keeps the old one", async () => {
  const { ann, boss } = await seedWorld();
  const viaApi = await api(boss, "POST", `/v1/agents/${ann.id}/keys`);
  expect(viaApi.status).toBe(201);
  const viaCli = await cli(boss, "keys", "rotate", "--agent", ann.slug, "--yes");
  expect(viaCli.ok).toBe(true);
  const cliKey = /ia_live_[\w-]+/.exec(JSON.stringify(viaCli.data))?.[0];
  if (cliKey === undefined) throw new Error("Expected a CLI key");
  for (const key of [read.key(viaApi), cliKey]) {
    expect(key).toMatch(/^ia_live_/);
    const me = await api({ key }, "GET", "/v1/me");
    expect(JSON.stringify(me.data)).toContain(ann.id);
  }
  expect((await api(ann, "GET", "/v1/me")).status).toBe(200);
});

it("is refused to workers and for unknown agents", async () => {
  const { ann, bob, boss } = await seedWorld();
  expect((await api(ann, "POST", `/v1/agents/${bob.id}/keys`)).status).toBe(403);
  const byWorker = await cli(ann, "keys", "rotate", "--agent", bob.slug, "--yes");
  expect(byWorker.code).toBe("forbidden");
  expect((await cli(boss, "keys", "rotate", "--agent", "nobody", "--yes")).ok).toBe(false);
});
