/** The developer docs (apex /docs and /docs/api-reference) are served from static assets by middleware/00.hosts.ts. */
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";

vi.mock("void/env", () => ({ env: {} }));
import hosts from "../middleware/00.hosts";

const files: Record<string, { body: string; type: string }> = {
  "/_sites/docs/": { body: "<html>docs home</html>", type: "text/html" },
  "/_sites/docs/cli": { body: "<html>cli</html>", type: "text/html" },
  "/_sites/docs/_next/static/a.js": { body: "x", type: "text/javascript" },
  "/_sites/docs/404.html": { body: "<html>docs missing</html>", type: "text/html" },
  "/_sites/api-reference/": { body: "<html>reference</html>", type: "text/html" },
  "/_sites/api-reference/assets/scalar.js": { body: "scalar", type: "text/javascript" },
  "/_sites/api-reference/404.html": { body: "<html>reference missing</html>", type: "text/html" },
  "/_sites/docs/cli/__next.%24oc%24slug.__PAGE__.txt": { body: "prefetch", type: "text/plain" },
};

/** Static assets answer a "$" file name with a redirect to its "%24" spelling, and a folder without its slash with a redirect. */
const moves: Record<string, string> = {
  "/_sites/docs/cli/__next.$oc$slug.__PAGE__.txt":
    "/_sites/docs/cli/__next.%24oc%24slug.__PAGE__.txt",
  "/_sites/docs/guides": "/_sites/docs/guides/",
};

const asset = {
  fetch: async (request: Request) => {
    const path = new URL(request.url).pathname;
    if (moves[path]) return new Response(null, { status: 307, headers: { location: moves[path] } });
    const file = files[path];
    return file
      ? new Response(file.body, { headers: { "content-type": file.type } })
      : new Response("nope", { status: 404 });
  },
};

const app = new Hono();
// Void's middleware type is a Hono middleware.
app.use("*", hosts as any);
app.all("*", (c) => c.text("worker"));

const get = (url: string, init?: RequestInit) => app.request(url, init, { ASSETS: asset });

describe("developer docs on the apex", () => {
  it("serves the docs site and the API reference from their static files", async () => {
    expect(await (await get("https://agenticid.cloud/docs")).text()).toBe("<html>docs home</html>");
    expect(await (await get("https://agenticid.cloud/docs/")).text()).toBe(
      "<html>docs home</html>",
    );
    expect(await (await get("https://agenticid.cloud/docs/cli/")).text()).toBe("<html>cli</html>");
    expect(await (await get("https://agenticid.cloud/docs/api-reference")).text()).toBe(
      "<html>reference</html>",
    );
    expect(
      await (await get("https://agenticid.cloud/docs/api-reference/assets/scalar.js")).text(),
    ).toBe("scalar");
  });

  it("caches hashed build files for good and answers a missing page with the site's 404", async () => {
    expect(
      (await get("https://agenticid.cloud/docs/_next/static/a.js")).headers.get("cache-control"),
    ).toContain("immutable");
    const missing = await get("https://agenticid.cloud/docs/nothing");
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe("<html>docs missing</html>");
    const referenceMissing = await get("https://agenticid.cloud/docs/api-reference/nothing");
    expect(referenceMissing.status).toBe(404);
    expect(await referenceMissing.text()).toBe("<html>reference missing</html>");
  });

  it("serves a docs prefetch file named with $ directly instead of redirecting to its %24 spelling", async () => {
    const response = await get("https://agenticid.cloud/docs/cli/__next.$oc$slug.__PAGE__.txt", {
      redirect: "manual",
    });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("prefetch");
    const moved = await get("https://agenticid.cloud/docs/guides", { redirect: "manual" });
    expect(moved.status).toBe(307);
    expect(moved.headers.get("location")).toBe("/docs/guides/");
  });

  it("only reads", async () => {
    expect((await get("https://agenticid.cloud/docs", { method: "POST" })).status).toBe(405);
  });

  it("lets the apex reach the Worker for the OpenAPI document and sends other paths to the app", async () => {
    expect(await (await get("https://agenticid.cloud/api/openapi.json")).text()).toBe("worker");
    expect((await get("https://agenticid.cloud/inbox", { redirect: "manual" })).status).toBe(302);
  });

  it("keeps the built files off every host's own paths", async () => {
    expect((await get("https://app.agenticid.cloud/_sites/docs/cli")).status).toBe(404);
    expect((await get("https://agenticid.cloud/_sites/docs/_next/static/a.js")).status).toBe(404);
    expect(await (await get("https://app.agenticid.cloud/")).text()).toBe("worker");
  });

  it("redirects the old docs hosts and the old app /docs address with a 301", async () => {
    for (const [from, location] of [
      ["https://docs.agenticid.cloud/cli", "https://agenticid.cloud/docs/cli"],
      ["https://api-reference.agenticid.cloud/", "https://agenticid.cloud/docs/api-reference"],
      ["https://app.agenticid.cloud/docs", "https://agenticid.cloud/docs"],
    ] as const) {
      const response = await get(from, { redirect: "manual" });
      expect(response.status, from).toBe(301);
      expect(response.headers.get("location"), from).toBe(location);
    }
  });
});
