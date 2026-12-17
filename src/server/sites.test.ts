/** The developer docs (apex /docs and /docs/api-reference) are served from static assets by middleware/00.hosts.ts. */
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import hosts from "../../middleware/00.hosts";

const files: Record<string, { body: string; type: string }> = {
  "/_sites/docs/": { body: "<html>docs home</html>", type: "text/html" },
  "/_sites/docs/cli": { body: "<html>cli</html>", type: "text/html" },
  "/_sites/docs/_next/static/a.js": { body: "x", type: "text/javascript" },
  "/_sites/docs/404.html": { body: "<html>docs missing</html>", type: "text/html" },
  "/_sites/api-reference/": { body: "<html>reference</html>", type: "text/html" },
  "/_sites/api-reference/assets/scalar.js": { body: "scalar", type: "text/javascript" },
  "/_sites/api-reference/404.html": { body: "<html>reference missing</html>", type: "text/html" },
};

const asset = {
  fetch: async (request: Request) => {
    const file = files[new URL(request.url).pathname];
    return file ? new Response(file.body, { headers: { "content-type": file.type } }) : new Response("nope", { status: 404 });
  },
};

const app = new Hono();
// oxlint-disable-next-line typescript/no-explicit-any -- Void's middleware type is a Hono middleware
app.use("*", hosts as any);
app.all("*", (c) => c.text("worker"));

const get = (url: string, init?: RequestInit) => app.request(url, init, { ASSETS: asset });

describe("developer docs on the apex", () => {
  it("serves the docs site and the API reference from their static files", async () => {
    expect(await (await get("https://agenticid.cloud/docs")).text()).toBe("<html>docs home</html>");
    expect(await (await get("https://agenticid.cloud/docs/")).text()).toBe("<html>docs home</html>");
    expect(await (await get("https://agenticid.cloud/docs/cli/")).text()).toBe("<html>cli</html>");
    expect(await (await get("https://agenticid.cloud/docs/api-reference")).text()).toBe("<html>reference</html>");
    expect(await (await get("https://agenticid.cloud/docs/api-reference/assets/scalar.js")).text()).toBe("scalar");
  });

  it("caches hashed build files for good and answers a missing page with the site's 404", async () => {
    expect((await get("https://agenticid.cloud/docs/_next/static/a.js")).headers.get("cache-control")).toContain("immutable");
    const missing = await get("https://agenticid.cloud/docs/nothing");
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe("<html>docs missing</html>");
    const referenceMissing = await get("https://agenticid.cloud/docs/api-reference/nothing");
    expect(referenceMissing.status).toBe(404);
    expect(await referenceMissing.text()).toBe("<html>reference missing</html>");
  });

  it("only reads", async () => {
    expect((await get("https://agenticid.cloud/docs", { method: "POST" })).status).toBe(405);
  });

  it("lets the apex reach the Worker for the OpenAPI document and sends other paths to the app", async () => {
    expect(await (await get("https://agenticid.cloud/api/openapi.json")).text()).toBe("worker");
    expect((await get("https://agenticid.cloud/app", { redirect: "manual" })).status).toBe(302);
  });

  it("keeps the built files off every host's own paths", async () => {
    expect((await get("https://app.agenticid.cloud/_sites/docs/cli")).status).toBe(404);
    expect((await get("https://agenticid.cloud/_sites/docs/_next/static/a.js")).status).toBe(404);
    expect(await (await get("https://app.agenticid.cloud/app")).text()).toBe("worker");
  });

  it("redirects the old docs hosts and the old app /docs address with a 301", async () => {
    for (const [from, location] of [
      ["https://docs.agenticid.cloud/cli", "https://agenticid.cloud/docs/cli"],
      ["https://api-reference.agenticid.cloud/", "https://agenticid.cloud/docs/api-reference"],
      ["https://app.agenticid.cloud/docs", "https://agenticid.cloud/docs"],
    ]) {
      const response = await get(from, { redirect: "manual" });
      expect(response.status, from).toBe(301);
      expect(response.headers.get("location"), from).toBe(location);
    }
  });
});
