/** The Drive page loader: the session's agents only, and the agent in the address when it is one of them. */
import { agents, mailboxes, workspaces } from "@schema";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { db } from "void/db";
import { z } from "zod";

import { page } from "./page";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const createdAt = new Date("2026-12-08T10:00:00Z");

async function seed(slug: string, bots: string[]): Promise<void> {
  const workspaceId = `ws_${slug}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug,
    name: `Name ${slug}`,
    clerkOrgId: `org_${slug}`,
    mailDomain: "mail.agenticid.cloud",
    createdAt,
  });
  for (const bot of bots) {
    await db
      .insert(agents)
      .values({ id: `ag_${slug}_${bot}`, workspaceId, slug: bot, displayName: bot, createdAt });
    await db.insert(mailboxes).values({
      id: `mb_${slug}_${bot}`,
      workspaceId,
      agentId: `ag_${slug}_${bot}`,
      address: `${bot}.${slug}@mail.agenticid.cloud`,
      createdAt,
    });
  }
}

const agentPage = z.looseObject({
  agent: z.string().nullable(),
  canWrite: z.boolean().optional(),
  console: z.looseObject({ mode: z.string() }),
});

/** The data of a page that works as one of the session's agents. */
function openPage(path: string, org: string): Promise<z.output<typeof agentPage>> {
  return page(path, org, agentPage);
}

beforeAll(async () => {
  await seed("alpha", ["ada", "bob"]);
  await seed("beta", ["eve"]);
  await seed("empty", []);
});

describe("drive page", () => {
  it("opens on the first agent, and on the one named in the address", async () => {
    expect((await openPage("/drive", "alpha")).agent).toBe("ada");
    expect((await openPage("/drive?agent=bob", "alpha")).agent).toBe("bob");
  });

  it("ignores an agent that is not in the session's workspace", async () => {
    const data = await openPage("/drive?agent=eve", "alpha");
    expect(data.agent).toBe("ada");
    expect(JSON.stringify(data)).not.toContain("eve");
  });

  it("has no agent to act as in a workspace without agents", async () => {
    expect((await openPage("/drive", "empty")).agent).toBeNull();
  });

  it("lists Drive in the live console", async () => {
    const data = await openPage("/drive", "alpha");
    expect(data.console.mode).toBe("live");
  });
});

describe("calendar and tasks pages", () => {
  it("open on the first agent or the one in the address, and pass the overlay, list and task along", async () => {
    expect(await openPage("/calendar", "alpha")).toMatchObject({
      agent: "ada",
      deadlines: false,
      list: null,
      task: null,
    });
    expect(await openPage("/calendar?agent=bob&tasks=1", "alpha")).toMatchObject({
      agent: "bob",
      deadlines: true,
    });
    expect(await openPage("/tasks?agent=bob&list=tl_1&task=tk_2", "alpha")).toMatchObject({
      agent: "bob",
      list: "tl_1",
      task: "tk_2",
    });
  });

  it("do not reveal agents of another workspace, and tell a member who cannot write", async () => {
    const data = await openPage("/tasks?agent=eve", "alpha");
    expect(data.agent).toBe("ada");
    expect(JSON.stringify(data)).not.toContain("eve");
    expect(data.canWrite).toBe(false);
  });
});
