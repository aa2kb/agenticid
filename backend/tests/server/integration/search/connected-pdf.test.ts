import { afterEach, expect, it as base, vi } from "vitest";

import { actorForKey } from "@/server/keys/actor";
import { consoleSearch } from "@/server/search/console";
import { callerForActor } from "@/server/teams/caller";

import { request } from "../../../support/app";
import type { ConnectedDouble } from "../../../support/connected-backend";
import { searchOutput } from "../../../support/search-output";
import { api, cli, seedWorld } from "../../../support/teams-world";
import type { Person, World } from "../../../support/teams-world";
import { connectedFixtures } from "./connected-fixtures";
import { installConnectedSearch } from "./install-connected-search";
import { upload } from "./upload";

const { findMatches } = searchOutput;

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

const it = base.extend("backend", { auto: true }, installConnectedSearch);

afterEach(() => {
  vi.restoreAllMocks();
});
const { indexes, firstSync } = connectedFixtures;
// Top hits from a real R2 source sync in the development namespace, 16 Dec 2026.
// Replay just the synthetic passages, substituting the local Drive's object IDs.
const pdfCases = [
  [
    "How much vacation do employees earn?",
    "nodes/fn_leaverules",
    0.5417772,
    "<!-- page 1 -->\nTime off\n\nStaff accrue two and a half days of paid leave for each completed month of servi ce. Unused days carry into the first quarter of the next year.",
  ],
  [
    "When does the truck insurance policy expire?",
    "nodes/fn_vancover",
    0.48731148,
    "<!-- page 1 -->\n## Fleet note\n\nCover for the delivery van lapses on 30 June.\n\nThe broker must receive the signed renewal form ten working days before that dat e.",
  ],
  [
    "What is the minimum length of a password?",
    "nodes/fn_signinsecrets",
    0.6611787,
    "<!-- page 1 -->\n## Account safety\n\nSecrets used to sign in must contain at least fourteen characters. They are changed only after a suspected leak.",
  ],
  [
    "Deadline for a customer refund?",
    "nodes/fn_returns",
    0.55350965,
    "<!-- page 1 -->\n## Shop terms\n\nBuyers may send back unopened goods within forty days. The money goes back to the card used for the purchase.",
  ],
  [
    "Where is the emergency meeting point?",
    "nodes/fn_alarmplan",
    0.4431561,
    "<!-- page 1 -->\n## Building safety\n\nWhen the siren sounds, leave by the east stairwell. Gather beside the bicycle shed and wait for the warden.",
  ],
  [
    "Scheduled downtime for maintenance",
    "nodes/fn_patchwindow",
    0.61166126,
    "<!-- page 1 -->\n## Systems note\n\nThe database is patched on the second Sunday of every month from 02:00 to 04:00. The customer portal cannot be reached during that time.",
  ],
  [
    "What is my food allowance while travelling?",
    "nodes/fn_tripmealsscan",
    0.5651874,
    "<!-- page 1 -->\n## Business trips\n\nMeals on abusiness trip are paid back up to 180 dirhams per day when a receipt isattached.",
  ],
] as const;

async function seedManuals(
  backend: ConnectedDouble,
): Promise<{ workspace: World; ids: Map<string, string>; drive: string; grant: string }> {
  const workspace = await seedWorld();
  const drive = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/drives", { name: "Test manuals" }),
    "drive",
  );
  const grant = searchOutput.resourceId(
    await api(workspace.ann, "PUT", `/v1/drives/${drive}/grants`, {
      subjectType: "agent",
      subjectId: workspace.bob.id,
      role: "viewer",
    }),
    "grant",
  );
  const ids = new Map<string, string>();
  for (const [question, key] of pdfCases) {
    ids.set(
      question,
      await upload(workspace.ann, drive, { name: `${key.split("/")[1]}.pdf`, text: "Test" }),
    );
  }
  await firstSync(backend);
  const instance = searchOutput.required(
    (await indexes()).find((i) => i.sourceId === drive),
  ).instance;
  vi.spyOn(backend, "search").mockImplementation(async (input) => {
    const hit = pdfCases.find(([question]) => question === input.query);
    if (!hit || !input.instances.includes(instance)) return [];
    return [
      {
        instance,
        key: `nodes/${ids.get(input.query)}`,
        score: hit[2],
        text: hit[3],
        at: null,
        metadata: {},
      },
    ];
  });
  return { workspace, ids, drive, grant };
}
const checkInterfaces = async (
  who: Person,
  query: string,
): Promise<ReturnType<typeof searchOutput.page>> => {
  const result = (await findMatches(who, query, "&scope=drive")).data;
  expect((await cli(who, "search", query, "--in", "drive")).data).toEqual(result);
  const reply = await request("/mcp", {
    method: "POST",
    bearer: who.key,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "search", arguments: { query, scope: "drive" } },
    }),
    headers: { "content-type": "application/json" },
  });
  expect(searchOutput.mcpResult(await reply.json()).structuredContent).toEqual(result);
  return result;
};

it("returns the seven PDF passages and links through each interface", async ({ backend }) => {
  const { workspace, ids, drive, grant } = await seedManuals(backend);
  const actor = searchOutput.required(await actorForKey(`Bearer ${workspace.ann.key}`));
  const caller = {
    ...callerForActor(actor),
    actorType: "member" as const,
    actorId: "test-user",
    agentId: null,
    admin: true,
    readAll: true,
  };
  for (const example of pdfCases) {
    const question = example[0];
    const passage = example[3];
    const result = await checkInterfaces(workspace.bob, question);
    expect(result.results).toHaveLength(1);
    const hit = searchOutput.required(result.results[0]);
    expect(hit.ref).toBe(`file/${ids.get(question)}`);
    expect(hit.url).toContain(ids.get(question));
    expect(hit.snippet).toContain(
      searchOutput.required(passage.trim().split("\n").at(-1)).slice(0, 24),
    );
    expect(hit.snippet).not.toContain("<!--");
    const res = await consoleSearch(
      new Request(`https://app.test/api/search?scope=drive&query=${encodeURIComponent(question)}`),
      { actor: { ...actor, userId: caller.actorId }, caller },
    );
    expect(await res.json()).toEqual(result);
  }
  await api(workspace.ann, "DELETE", `/v1/drives/${drive}/grants/${grant}`);
  expect((await checkInterfaces(workspace.bob, pdfCases[6][0])).results).toEqual([]);
  expect((await checkInterfaces(workspace.ann, pdfCases[6][0])).results).toHaveLength(1);
});
