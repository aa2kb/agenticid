/** The developer docs (apex /docs and /docs/api-reference) are served from static assets by middleware/00.hosts.ts. */
import { describe, expect, it, vi } from "vitest";

import { getPage } from "./docs-app";

vi.mock("void/env", () => ({ env: {} }));

describe("developer docs on the apex", () => {
  it("serves the docs site and the API reference from their static files", async () => {
    expect(await (await getPage("https://agenticid.cloud/docs")).text()).toBe(
      "<html>docs home</html>",
    );
    expect(await (await getPage("https://agenticid.cloud/docs/")).text()).toBe(
      "<html>docs home</html>",
    );
    expect(await (await getPage("https://agenticid.cloud/docs/cli/")).text()).toBe(
      "<html>cli</html>",
    );
    expect(await (await getPage("https://agenticid.cloud/docs/api-reference")).text()).toBe(
      "<html>reference</html>",
    );
    expect(
      await (await getPage("https://agenticid.cloud/docs/api-reference/assets/scalar.js")).text(),
    ).toBe("scalar");
  });

  it("caches hashed build files for good and answers a missing page with the site's 404", async () => {
    expect(
      (await getPage("https://agenticid.cloud/docs/_next/static/a.js")).headers.get(
        "cache-control",
      ),
    ).toContain("immutable");
    const missing = await getPage("https://agenticid.cloud/docs/nothing");
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe("<html>docs missing</html>");
    const referenceMissing = await getPage("https://agenticid.cloud/docs/api-reference/nothing");
    expect(referenceMissing.status).toBe(404);
    expect(await referenceMissing.text()).toBe("<html>reference missing</html>");
  });

  it("serves a docs prefetch file named with $ directly instead of redirecting to its %24 spelling", async () => {
    const response = await getPage(
      "https://agenticid.cloud/docs/cli/__next.$oc$slug.__PAGE__.txt",
      {
        redirect: "manual",
      },
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("prefetch");
    const moved = await getPage("https://agenticid.cloud/docs/guides", { redirect: "manual" });
    expect(moved.status).toBe(307);
    expect(moved.headers.get("location")).toBe("/docs/guides/");
  });
});

describe("the other addresses around the docs", () => {
  it("only reads", async () => {
    expect((await getPage("https://agenticid.cloud/docs", { method: "POST" })).status).toBe(405);
  });

  it("lets the apex reach the Worker for the OpenAPI document and sends other paths to the app", async () => {
    expect(await (await getPage("https://agenticid.cloud/api/openapi.json")).text()).toBe("worker");
    expect((await getPage("https://agenticid.cloud/inbox", { redirect: "manual" })).status).toBe(
      302,
    );
  });

  it("keeps the built files off every host's own paths", async () => {
    expect((await getPage("https://app.agenticid.cloud/_sites/docs/cli")).status).toBe(404);
    expect((await getPage("https://agenticid.cloud/_sites/docs/_next/static/a.js")).status).toBe(
      404,
    );
    expect(await (await getPage("https://app.agenticid.cloud/")).text()).toBe("worker");
  });

  it("redirects the old docs hosts and the old app /docs address with a 301", async () => {
    for (const [from, location] of [
      ["https://docs.agenticid.cloud/cli", "https://agenticid.cloud/docs/cli"],
      ["https://api-reference.agenticid.cloud/", "https://agenticid.cloud/docs/api-reference"],
      ["https://app.agenticid.cloud/docs", "https://agenticid.cloud/docs"],
    ] as const) {
      const response = await getPage(from, { redirect: "manual" });
      expect(response.status, from).toBe(301);
      expect(response.headers.get("location"), from).toBe(location);
    }
  });
});
