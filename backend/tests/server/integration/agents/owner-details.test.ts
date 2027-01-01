import { expect, it, vi } from "vitest";
import { z } from "zod";

import { api, cli, seedWorld } from "../../../support/teams-world";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const drivesAnswer = z.object({ drives: z.array(z.unknown()) });

it("keeps owner and member details scoped to the visible roster", async () => {
  const world = await seedWorld();
  const { ann } = world;
  const owner = { id: ann.id, name: "Ann", avatar: { shape: "cloud" } };
  const keys = await cli(ann, "keys", "list");
  expect(keys.data).toMatchObject({ apiKeys: [{ owner }] });
  const made = await api(ann, "POST", "/v1/tasks/lists", { name: "Reading" });
  expect(made.data).toMatchObject({ list: { owner: { id: ann.id } } });
  const answer = await api(ann, "GET", "/v1/drives");
  const [first] = drivesAnswer.parse(answer.data).drives;
  const sharing = { shared: false, owner: { id: ann.id }, members: [] };
  expect(first).toMatchObject({ sharing });
});
