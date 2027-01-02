import { describe, expect, it as base, vi } from "vitest";
import { z } from "zod";

import { apiDocument } from "@/server/api/api-document";

import { makeGitFolder, startGitServer } from "../../../support/git-test";
import { cast } from "./cast";
import { scenario } from "./scenario";
import { viaCli } from "./via-cli";
import { viaApi, viaConsole } from "./via-http";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);
const orgMembers = vi.hoisted(() => new Map<string, string[]>());
vi.mock("@/server/clerk-orgs", () => ({
  memberClerkIds: async (orgId: string) => orgMembers.get(orgId) ?? [],
}));
vi.mock("@/server/clerk/account-enabled", () => ({
  accountEnabled: async () => true,
}));
vi.mock("@/server/clerk/organization-ids-of", () => ({
  organizationIdsOf: async (clerkUserId: string) =>
    [...orgMembers].filter(([, ids]) => ids.includes(clerkUserId)).map(([org]) => org),
}));

const withFolder = base.extend("folder", { scope: "file" }, makeGitFolder);
const it = withFolder.extend("server", { scope: "file", auto: true }, startGitServer);

describe("Repositories behave the same from the API, the CLI and the console", () => {
  it("gives identical traces", async ({ server }) => {
    const byApi = await scenario(viaApi, await cast(server, "agent", orgMembers));
    const byCli = await scenario(viaCli, await cast(server, "agent", orgMembers));
    const byConsole = await scenario(viaConsole, await cast(server, "user", orgMembers));
    expect(byCli).toEqual(byApi);
    expect(byConsole).toEqual(byApi);
    const codes = new Set(byApi.map((step) => step.code));
    for (const code of [
      "name_taken",
      "invalid_name",
      "not_found",
      "forbidden",
      "invalid_subject",
      "ref_not_found",
      "invalid_request",
    ]) {
      expect(codes).toContain(code);
    }
  }, 120_000);

  it("covers every public operation", () => {
    const doc = z
      .object({ paths: z.record(z.string(), z.record(z.string(), z.unknown())) })
      .parse(apiDocument());
    const operations = Object.entries(doc.paths)
      .filter(([route]) => route.startsWith("/v1/repos"))
      .flatMap(([, methods]) => Object.keys(methods));
    expect(operations).toHaveLength(Object.keys(viaCli).length);
  });
});
