import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { it, expect, vi } from "vitest";

import { testEnv } from "../../../support/clerk";
import { artifactsSimulator, gitHttpServer } from "../../../support/git-server";
import { memoryBucket } from "../../../support/memory-bucket";
import { memoryD1 } from "../../../support/memory-d1";
import { installStores } from "../../../support/stores";
import { readRoutes } from "./read-routes";
import { readTools } from "./read-tools";
import { seedReads } from "./seed";
import { snapshot, customerData } from "./snapshots";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);
vi.mock("@/server/clerk-orgs", () => ({
  memberClerkIds: async () => [],
}));
vi.mock("@/server/clerk/account-enabled", () => ({
  accountEnabled: async () => true,
}));
vi.mock("@/server/clerk/organization-ids-of", () => ({
  organizationIdsOf: async () => ["org_read"],
}));

it("freezes all 42 tables across every GET, read-only MCP tool and a real git fetch", async () => {
  const artifacts = await artifactsSimulator();
  const http = await gitHttpServer();
  const dir = await mkdtemp(join(tmpdir(), "paused-fetch-"));

  const state: typeof testEnv & { CUTOVER_READ_ONLY?: string } = testEnv;
  const customer = memoryD1();
  installStores({ databases: customer, drive: memoryBucket(), repos: artifacts.storage });
  try {
    const data = await seedReads(dir, http.url);
    const { runGit, remote } = data;
    const before = await snapshot();
    const previous = customerData(customer);
    const errors = vi.spyOn(console, "error");
    state.CUTOVER_READ_ONLY = "on";
    const { files, paths } = await readRoutes(data);
    const readers = await readTools(data);
    // A fresh object store forces a real upload-pack POST, not just remote discovery.
    await runGit("init", "empty");
    await runGit("-C", "empty", "fetch", remote, "main");
    await runGit("-C", "empty", "cat-file", "-e", "FETCH_HEAD:readme");
    expect(await snapshot()).toEqual(before);
    expect(customerData(customer)).toEqual(previous);
    expect(errors).not.toHaveBeenCalled();

    process.stdout.write(
      `unchanged: 42 tables, ${files} GET exports, ${paths} OpenAPI reads, ${readers} MCP reads and Git fetch\n`,
    );
  } finally {
    delete state.CUTOVER_READ_ONLY;
    vi.restoreAllMocks();
    installStores({});
    http.server.close();
    await artifacts.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 60_000);
