import { agents, mailboxes, workspaces } from "@schema";
import { afterEach, expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { MAIL_DOMAIN } from "@/lib/brand";
import { writeAgent } from "@/server/agents/write-agent";
import { prepareRename } from "@/server/mail/prepare-rename";
import { findRecipient } from "@/server/mail/recipients";
import { reconcileMail } from "@/server/mail/reconcile";
import { client } from "@/server/mail/routing";
import type { Rule } from "@/server/mail/routing-rule";

vi.mock("void/db", async () => (await import("../../support/test-db")).voidDbMock());
vi.mock("void/env", () => ({
  env: { MAIL_ROUTING_ZONE_ID: "1".repeat(32), MAIL_ROUTING_TOKEN: "fixture" },
}));
const address = `robin.checks@${MAIL_DOMAIN}`;
const zone = "1".repeat(32);
/** The provider's side: its rules, the writes it received and how many of the next ones it refuses. */
type Provider = { rules: Rule[]; writes: number; failed: number };
const createdAt = new Date();
const creator = {
  workspaceId: "ws_check",
  workspaceSlug: "checks",
  mailDomain: MAIL_DOMAIN,
  actorType: "member" as const,
  actorId: "member",
};
const create = (): Promise<{ id: string; address: string }> =>
  writeAgent(creator, {
    slug: "robin",
    displayName: "Robin",
    title: "",
    team: "",
    managerId: null,
    teamIds: [],
    canCreateTeams: true,
  });

function mockRule(i: number): Rule {
  return {
    id: i.toString(16).padStart(32, "0"),
    name: "unmanaged",
    enabled: true,
    matchers: [{ type: "literal", field: "to", value: `other${i}@${MAIL_DOMAIN}` }],
    actions: [{ type: "worker", value: ["agenticid"] }],
  };
}
const it = base.extend("provider", { auto: true }, async () => {
  await db.delete(mailboxes);
  await db
    .insert(workspaces)
    .values({
      id: creator.workspaceId,
      slug: "checks",
      name: "Test",
      mailDomain: MAIL_DOMAIN,
      createdAt,
    })
    .onConflictDoNothing();
  const provider: Provider = { rules: [], writes: 0, failed: 0 };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const u = new URL(url);
      if (
        init.redirect !== "manual" ||
        u.origin !== "https://api.cloudflare.com" ||
        !u.pathname.startsWith(`/client/v4/zones/${zone}/email/routing/rules`) ||
        new Headers(init.headers).get("authorization") !== "Bearer fixture"
      ) {
        throw new Error(`Unexpected mail routing request: ${url}`);
      }
      if (init.method === "GET") {
        const start = (Number(u.searchParams.get("page")) - 1) * 100;
        return Response.json({
          success: true,
          result: provider.rules.slice(start, start + 100),
          result_info: { total_count: provider.rules.length },
        });
      }
      if (init.method === "DELETE") {
        provider.rules = provider.rules.filter((r) => !url.endsWith(`/${r.id}`));
        return Response.json({ success: true, result: {} });
      }
      provider.writes++;
      if (provider.failed-- > 0) return Response.json({ success: false }, { status: 503 });
      const rule = { ...mockRule(provider.writes), ...JSON.parse(String(init.body)) } as Rule;
      provider.rules.push(rule);
      return Response.json({ success: true, result: rule });
    }),
  );
  return provider;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("refuses full domains before adding an agent, counting all pages", async ({ provider }) => {
  provider.rules = Array.from({ length: 200 }, (_, i) => mockRule(i));
  const log = vi.spyOn(console, "warn").mockImplementation(() => {});
  await expect(create()).rejects.toMatchObject({ code: "mail_routing_limit", status: 409 });
  expect(log).toHaveBeenCalledWith("Mail routing capacity", { count: 200, limit: 200 });
  expect(provider.writes).toBe(0);
  expect(await db.select().from(agents)).toHaveLength(0);
});
it("does not adopt, overwrite or remove an unrelated matching rule", async ({ provider }) => {
  const foreign = mockRule(2);
  foreign.matchers[0]!.value = address;
  provider.rules.push(foreign);
  await expect(create()).rejects.toMatchObject({ code: "mail_routing_unavailable" });
  await reconcileMail();
  expect(provider.rules).toEqual([foreign]);
  expect(provider.writes).toBe(0);
});
it("retries an unavailable provider without leaving a new active address", async ({ provider }) => {
  provider.failed = 3;
  await expect(create()).rejects.toMatchObject({ status: 503 });
  expect(provider.writes).toBe(3);
  expect(await findRecipient(address)).toBeUndefined();
  expect(await db.select().from(agents)).toHaveLength(0);
});
it("reserves one route, repairs drift and removes only its own orphan", async ({ provider }) => {
  provider.failed = 1;
  const created = await create();
  expect(created.address).toBe(address);
  expect(provider.writes).toBe(2);
  expect(provider.rules[0]).toMatchObject({
    enabled: true,
    matchers: [{ type: "literal", field: "to", value: address }],
    actions: [{ type: "worker", value: ["agenticid"] }],
  });
  await reconcileMail();
  expect(provider.writes).toBe(2);
  provider.rules = [mockRule(99)];
  provider.failed = 3;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await reconcileMail();
  expect(await findRecipient(address)).toBeUndefined();
  await reconcileMail();
  expect((await findRecipient(address))?.agentId).toBe(created.id);
  const retire = await prepareRename(creator.workspaceId, "renamed");
  const next = address.replace(".checks@", ".renamed@");
  await db.update(mailboxes).set({ address: next }).where(eq(mailboxes.agentId, created.id));
  await retire?.();
  await reconcileMail();
  expect(provider.rules.some((r) => r.matchers[0]?.value === next)).toBe(true);
  expect(provider.rules.some((r) => r.matchers[0]?.value === address)).toBe(false);
  await db.delete(mailboxes);
  await reconcileMail();
  expect(provider.rules).toHaveLength(2);
  for (const rule of provider.rules) rule.name = rule.name.replace(/ [0-9]{13}$/, " 1000000000000");
  await reconcileMail(client(zone, "fixture"));
  expect(provider.rules).toEqual([mockRule(99)]);
});

it("keeps the routing credential on its configured origin across redirects", async () => {
  const redirect = vi.fn(async () => Response.redirect("https://example.invalid/", 307));
  await expect(client(zone, "fixture", redirect).list()).rejects.toMatchObject({ status: 503 });
  expect(redirect).toHaveBeenCalledTimes(2);
  for (const args of redirect.mock.calls as unknown as [string, RequestInit][]) {
    expect(new URL(args[0]).origin).toBe("https://api.cloudflare.com");
    expect(args[1].redirect).toBe("manual");
  }
});
