import { auditLog, mailboxes, workspaces, workspaceReservations } from "@schema";
import { describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { APP_URL } from "@/lib/brand";
import names from "@/lib/workspace/blocklist.json";
import { slugError, reservedSlug } from "@/lib/workspace/rules";
import { CONTENT_ORIGIN, contentResponse } from "@/server/workspace/content";
import { invitationHtml } from "@/server/workspace/invitation";

import { request, TEST_ORIGIN } from "../support/app";
import { sessionToken, signIn, testEnv } from "../support/clerk";
import { api, cli, seedWorld } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);

const address = "/v1/workspace/address";
const branding = "/v1/workspace/branding";
const headers = { "content-type": "application/json", origin: TEST_ORIGIN };
const svg = (markup: string): string => `data:image/svg+xml;base64,${btoa(markup)}`;

describe("Workspace controls", () => {
  it("reserves the entire upstream list, extra names, impersonations and deployed DNS labels on all paths", async () => {
    const w = await seedWorld();
    expect(names.length).toBeGreaterThan(500);
    for (const name of names) expect(reservedSlug(name.toUpperCase())).toBe(true);
    await db.insert(workspaceReservations).values({ slug: "zone-only" });
    const person = signIn("controls@example.com", "Test", "Member");
    testEnv.WORKSPACE_CREATORS = "*";
    for (const slug of [
      "Admin",
      "api2",
      "ns3",
      "v12",
      "xn--evil",
      "G00GLE-pay",
      "a-genTic1d-help",
      "zone-only",
      "clkmail",
      "content",
    ]) {
      const check = await cli(w.ann, "workspace", "check", slug);
      expect(check.data).toMatchObject({ available: false, reason: "That address is reserved" });
      expect(
        (
          await api(w.boss, "PATCH", address, {
            currentSlug: `${w.suffix}-co`,
            slug,
            confirm: true,
          })
        ).status,
      ).toBe(400);
      const create = await request("/api/workspaces", {
        cookie: person.token,
        method: "POST",
        headers,
        body: JSON.stringify({ name: "Company", slug }),
      });
      expect([400, 409]).toContain(create.status);
    }
    expect(slugError("orchard-labs")).toBeNull();
    expect((await api(w.boss, "GET", "/v1/workspace/availability?slug=orchard-labs")).data).toEqual(
      { available: true, slug: "orchard-labs", reason: null },
    );
  });

  it("changes every mailbox together and keeps the old address unavailable", async () => {
    const w = await seedWorld();
    const other = await seedWorld();
    const old = `${w.suffix}-co`;
    expect((await cli(w.boss, "workspace", "address")).data).toMatchObject({
      slug: old,
      nextAllowedAt: null,
      canEdit: true,
    });
    expect((await cli(w.boss, "workspace", "rename", "orchard-labs", "--from", old)).code).toBe(
      "usage",
    );
    expect(
      (
        await api(w.boss, "PATCH", address, {
          slug: "orchard-labs",
          currentSlug: "stale",
          confirm: true,
        })
      ).status,
    ).toBe(409);
    expect(
      (await api(w.boss, "PATCH", address, { slug: "orchard-labs", currentSlug: old })).status,
    ).toBe(400);
    const renamed = await cli(
      w.boss,
      "workspace",
      "rename",
      "Orchard-Labs",
      "--from",
      old,
      "--yes",
    );
    expect(renamed.data).toMatchObject({ slug: "orchard-labs", canEdit: true });
    const mail = await db.select().from(mailboxes).where(eq(mailboxes.workspaceId, w.workspaceId));
    expect(mail).toHaveLength(5);
    expect(mail.every((m) => m.address.endsWith(".orchard-labs@mail.agenticid.cloud"))).toBe(true);
    expect((await cli(other.boss, "workspace", "check", old)).data.available).toBe(false);
    expect((await cli(other.boss, "workspace", "address")).data.slug).toBe(`${other.suffix}-co`);
    const retry = await request(address, {
      method: "PATCH",
      bearer: w.boss.key,
      headers,
      body: JSON.stringify({ slug: "another-suffix", currentSlug: "orchard-labs", confirm: true }),
    });
    expect(retry.status).toBe(429);
    expect(Number(retry.headers.get("retry-after"))).toBeGreaterThan(86_390);
    expect(await retry.json()).toMatchObject({ nextAllowedAt: renamed.data.nextAllowedAt });
    expect(
      (
        await cli(
          w.boss,
          "workspace",
          "rename",
          "another-suffix",
          "--from",
          "orchard-labs",
          "--yes",
        )
      ).code,
    ).toBe("address_cooldown");
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.parse(renamed.data.nextAllowedAt));
      expect(
        (
          await api(w.boss, "PATCH", address, {
            slug: "another-suffix",
            currentSlug: "orchard-labs",
            confirm: true,
          })
        ).status,
      ).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it("serializes competing confirmations and leaves just one audit row", async () => {
    const w = await seedWorld();
    const results = await Promise.all(
      ["cedar-orchard", "cedar-studio"].map((slug) =>
        api(w.boss, "PATCH", address, { slug, currentSlug: `${w.suffix}-co`, confirm: true }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 429]);
    const log = await db.select().from(auditLog).where(eq(auditLog.workspaceId, w.workspaceId));
    expect(log.filter((r) => r.action === "workspace.address_changed")).toHaveLength(1);
  });

  it("checks the session organization, origin and Admin role, independently of manager permission", async () => {
    const w = await seedWorld();
    const orgId = `org_${w.suffix}`;
    await db.update(workspaces).set({ clerkOrgId: orgId }).where(eq(workspaces.id, w.workspaceId));
    const session = (rol: string): string =>
      sessionToken({ sub: "user_controls", email: "owner@example.com", o: { id: orgId, rol } });
    for (const path of ["address", "branding", "availability?slug=cedar"]) {
      const anonymous = await request(`/api/workspace/${path}`);
      expect(anonymous.status).toBe(401);
      expect(anonymous.headers.get("cache-control")).toBe("private, no-store");
      const response = await request(`/api/workspace/${path}`, { bearer: session("member") });
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
    for (const path of [address, branding]) {
      expect((await request(path)).status).toBe(401);
      expect((await api(w.ann, "GET", path)).data.canEdit).toBe(false);
      const body =
        path === address
          ? { currentSlug: `${w.suffix}-co`, slug: "cedar-field", confirm: true }
          : { publicHeader: false };
      expect((await api(w.ann, "PATCH", path, body)).status).toBe(403);
      const route = path.replace("/v1/", "/api/");
      const options = {
        method: "PATCH" as const,
        headers,
        body: JSON.stringify(body),
        bearer: session("admin"),
      };
      expect((await request(route, { ...options, bearer: session("basic_member") })).status).toBe(
        403,
      );
      expect(
        (
          await request(route, {
            ...options,
            headers: { ...headers, origin: "https://other.example" },
          })
        ).status,
      ).toBe(403);
      expect(
        (await request(route, { ...options, headers: { ...headers, "x-console-org": "wrong" } }))
          .status,
      ).toBe(403);
      expect((await request(route, options)).status).toBe(200);
    }
    expect((await cli(w.ann, "workspace", "brand", "--header", "off")).code).toBe("forbidden");
    expect(
      (await cli(w.ann, "workspace", "rename", "new-place", "--from", "cedar-field", "--yes")).code,
    ).toBe("forbidden");
  });

  it("applies partial updates, contrast checks, image validation and logo revocation", async () => {
    const w = await seedWorld();
    expect((await cli(w.ann, "workspace", "branding")).data).toMatchObject({
      customColors: false,
      logoUrl: null,
    });
    for (const patch of [
      { accent: "red" },
      { headerText: "#181818" },
      { logo: svg('<svg onload="x()"/>') },
      { logo: svg("<svg><script/></svg>") },
      { logo: svg("a".repeat(524_288)) },
      { logo: "data:image/png;base64,YQ==" },
    ]) {
      expect((await api(w.boss, "PATCH", branding, patch)).status).toBe(400);
    }
    const data = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>';
    const saved = await api(w.boss, "PATCH", branding, { logo: svg(data), accent: "#DDEEFF" });
    expect(saved.data).toMatchObject({ accent: "#ddeeff", customColors: true });
    const url = new URL(saved.data.logoUrl);
    const image = await request(url.pathname);
    expect(image.headers.get("content-security-policy")).toContain("sandbox");
    expect(await image.text()).toBe(data);
    expect(
      (await cli(w.ann, "workspace", "logo", url.pathname.split("/").pop()!, "--out", "logo.svg"))
        .ok,
    ).toBe(true);
    const changed = await cli(
      w.boss,
      "workspace",
      "brand",
      "--header",
      "off",
      "--background",
      "#000000",
      "--text",
      "#ffffff",
    );
    expect(changed.data).toMatchObject({
      publicHeader: false,
      headerBackground: "#000000",
      accent: "#ddeeff",
      logoUrl: url.href,
    });
    expect(invitationHtml(saved.data, "<b>Guest</b>", "https://example.test")).toContain(
      "&lt;b&gt;Guest",
    );
    expect(invitationHtml(changed.data, "Canceled", "https://example.test")).not.toContain("<img");
    expect((await cli(w.boss, "workspace", "brand", "--reset-logo")).data.logoUrl).toBeNull();
    expect((await request(url.pathname)).status).toBe(404);
  });

  it("keeps owner and member details scoped to the visible roster", async () => {
    const w = await seedWorld();
    const keys = (await cli(w.ann, "keys", "list")).data.apiKeys;
    expect(keys).toMatchObject([
      { owner: { id: w.ann.id, name: "Ann", avatar: { shape: "cloud" } } },
    ]);
    const made = await api(w.ann, "POST", "/v1/tasks/lists", { name: "Reading" });
    expect(made.data.list.owner.id).toBe(w.ann.id);
    const drives = await api(w.ann, "GET", "/v1/drives");
    expect(drives.data.drives[0].sharing).toMatchObject({
      shared: false,
      owner: { id: w.ann.id },
      members: [],
    });
  });

  it("restricts content to bearer reads, the app origin and one workspace", async () => {
    const w = await seedWorld();
    const orgId = `org_${w.suffix}`;
    await db.update(workspaces).set({ clerkOrgId: orgId }).where(eq(workspaces.id, w.workspaceId));
    const path = "/api/messages/msg_missing/attachments/att_missing";
    const bearer = sessionToken({
      sub: "user_preview",
      email: "preview@example.com",
      o: { id: orgId, rol: "admin" },
    });
    const options = {
      origin: CONTENT_ORIGIN,
      headers: { origin: APP_URL, "x-console-org": orgId },
      bearer,
    };
    expect((await request("/api/me", options)).status).toBe(404);
    expect((await request(path, { ...options, cookie: bearer })).status).toBe(403);
    expect(
      (
        await request(path, {
          ...options,
          headers: { ...options.headers, "x-console-org": "wrong" },
        })
      ).status,
    ).toBe(403);
    const missing = await request(path, options);
    expect(missing.status).toBe(404);
    expect(missing.headers.get("access-control-allow-origin")).toBe(APP_URL);
    const preflight = await contentResponse(
      new Request(CONTENT_ORIGIN + path, { method: "OPTIONS", headers: { origin: APP_URL } }),
      async () => {
        throw new Error("Unexpected session read");
      },
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-headers")).toContain("x-console-org");
    const response = await contentResponse(
      new Request(CONTENT_ORIGIN + path, {
        headers: { ...options.headers, authorization: "Bearer example" },
      }),
      async () => new Response("bytes", { headers: { "set-cookie": "unsafe" } }),
    );
    expect(await response.text()).toBe("bytes");
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(response.headers.get("content-security-policy")).toContain("sandbox");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });
});
