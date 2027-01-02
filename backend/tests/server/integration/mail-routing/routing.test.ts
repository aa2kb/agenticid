import "./setup";
import { agents, mailboxes, workspaces } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { MAIL_DOMAIN } from "@/lib/brand";
import { writeAgent } from "@/server/agents/write-agent";
import { prepareRename } from "@/server/mail/prepare-rename";
import { findRecipient } from "@/server/mail/recipients";
import { reconcileMail } from "@/server/mail/reconcile";
import { client } from "@/server/mail/routing";

import { providerFetch, unmanagedRule, ZONE } from "./provider";
import type { Provider } from "./provider";

const WORKSPACE_ID = "ws_check";
const ADDRESS = `robin.checks@${MAIL_DOMAIN}`;

async function addRobin(): Promise<{ id: string; address: string }> {
  const creator = {
    workspaceId: WORKSPACE_ID,
    workspaceSlug: "checks",
    mailDomain: MAIL_DOMAIN,
    actorType: "member" as const,
    actorId: "member",
  };
  return writeAgent(creator, {
    slug: "robin",
    displayName: "Robin",
    title: "",
    team: "",
    managerId: null,
    teamIds: [],
    canCreateTeams: true,
  });
}

const it = base.extend("provider", { auto: true }, async () => {
  await db.delete(mailboxes);
  const workspace = { id: WORKSPACE_ID, slug: "checks", name: "Test", mailDomain: MAIL_DOMAIN };
  await db
    .insert(workspaces)
    .values({ ...workspace, createdAt: new Date() })
    .onConflictDoNothing();
  const provider: Provider = { rules: [], writes: 0, failed: 0 };
  vi.stubGlobal("fetch", vi.fn(providerFetch(provider)));
  return provider;
});

it("refuses full domains before adding an agent, counting all pages", async ({ provider }) => {
  provider.rules = Array.from({ length: 200 }, (_, index) => unmanagedRule(index));
  const log = vi.spyOn(console, "warn").mockImplementation(() => {});
  await expect(addRobin()).rejects.toMatchObject({ code: "mail_routing_limit", status: 409 });
  expect(log).toHaveBeenCalledWith('{"msg":"Mail routing capacity","count":200,"limit":200}');
  expect(provider.writes).toBe(0);
  expect(await db.select().from(agents)).toHaveLength(0);
});
it("does not adopt, overwrite or remove an unrelated matching rule", async ({ provider }) => {
  const foreign = unmanagedRule(2);
  foreign.matchers[0]!.value = ADDRESS;
  provider.rules.push(foreign);
  await expect(addRobin()).rejects.toMatchObject({ code: "mail_routing_unavailable" });
  await reconcileMail();
  expect(provider.rules).toEqual([foreign]);
  expect(provider.writes).toBe(0);
});
it("retries an unavailable provider without leaving a new active address", async ({ provider }) => {
  provider.failed = 3;
  await expect(addRobin()).rejects.toMatchObject({ status: 503 });
  expect(provider.writes).toBe(3);
  expect(await findRecipient(ADDRESS)).toBeUndefined();
  expect(await db.select().from(agents)).toHaveLength(0);
});
it("reserves one route, repairs drift and removes only its own orphan", async ({ provider }) => {
  provider.failed = 1;
  const created = await addRobin();
  expect(created.address).toBe(ADDRESS);
  expect(provider.writes).toBe(2);
  expect(provider.rules[0]).toMatchObject({
    enabled: true,
    matchers: [{ type: "literal", field: "to", value: ADDRESS }],
    actions: [{ type: "worker", value: ["agenticid"] }],
  });
  await reconcileMail();
  expect(provider.writes).toBe(2);
  provider.rules = [unmanagedRule(99)];
  provider.failed = 3;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await reconcileMail();
  expect(await findRecipient(ADDRESS)).toBeUndefined();
  await reconcileMail();
  expect((await findRecipient(ADDRESS))?.agentId).toBe(created.id);
  const retire = await prepareRename(WORKSPACE_ID, "renamed");
  const next = ADDRESS.replace(".checks@", ".renamed@");
  await db.update(mailboxes).set({ address: next }).where(eq(mailboxes.agentId, created.id));
  await retire?.();
  await reconcileMail();
  expect(provider.rules.some((rule) => rule.matchers[0]?.value === next)).toBe(true);
  expect(provider.rules.some((rule) => rule.matchers[0]?.value === ADDRESS)).toBe(false);
  await db.delete(mailboxes);
  await reconcileMail();
  expect(provider.rules).toHaveLength(2);
  for (const rule of provider.rules) rule.name = rule.name.replace(/ [0-9]{13}$/, " 1000000000000");
  await reconcileMail(client(ZONE, "fixture"));
  expect(provider.rules).toEqual([unmanagedRule(99)]);
});

it("keeps the routing credential on its configured origin across redirects", async () => {
  const redirect = vi.fn(async () => Response.redirect("https://example.invalid/", 307));
  await expect(client(ZONE, "fixture", redirect).list()).rejects.toMatchObject({ status: 503 });
  expect(redirect).toHaveBeenCalledTimes(2);
  for (const args of redirect.mock.calls as unknown as [string, RequestInit][]) {
    expect(new URL(args[0]).origin).toBe("https://api.cloudflare.com");
    expect(args[1].redirect).toBe("manual");
  }
});
