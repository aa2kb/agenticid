import { describe, expect, it } from "vitest";

import { developerSite, hostRedirect, siteAssetPath } from "@/lib/hosts";

const to = (url: string): string | null => hostRedirect(new URL(url))?.location ?? null;

describe("hostRedirect", () => {
  it("serves the landing page and its files on the apex", () => {
    for (const path of [
      "/",
      "/?ref=x",
      "/favicon.svg",
      "/assets/x.js",
      "/landing/inbox.png",
      "/site.webmanifest",
    ]) {
      expect(to(`https://agenticid.cloud${path}`), path).toBeNull();
    }
  });

  it("leaves the landing's own pages, About, Field notes and the blog, on the apex (the landing Worker serves them)", () => {
    for (const path of [
      "/about",
      "/notes",
      "/notes/connect-an-agent-to-its-inbox",
      "/blog",
      "/blog/a-post",
      "/blog/rss.xml",
      "/sitemap.xml",
      "/robots.txt",
    ]) {
      expect(to(`https://agenticid.cloud${path}`), path).toBeNull();
    }
  });

  it("sends an app-host address of a landing page to the apex, path and query kept", () => {
    for (const path of [
      "/about",
      "/notes",
      "/notes/connect-an-agent-to-its-inbox",
      "/blog",
      "/blog/a-post?x=1",
      "/blog/rss.xml",
    ]) {
      expect(hostRedirect(new URL(`https://app.agenticid.cloud${path}`)), path).toEqual({
        location: `https://agenticid.cloud${path}`,
        status: 301,
      });
    }
    // Only whole path segments count, and the console's own root stays on the app host.
    for (const path of ["/", "/aboutx", "/blogx", "/notes-x"]) {
      expect(hostRedirect(new URL(`https://app.agenticid.cloud${path}`)), path).toBeNull();
    }
  });

  it("answers an unknown apex path itself, so it is a real 404 and not a redirect to the app", () => {
    // Only whole path segments count: look-alikes of a page or an app section are unknown paths too.
    for (const path of [
      "/aboutx",
      "/notesx",
      "/about-us",
      "/blogx",
      "/apple",
      "/documents",
      "//evil.example/x",
      "/nothing-here",
    ]) {
      expect(to(`https://agenticid.cloud${path}`), path).toBeNull();
    }
  });

  it("sends the app's own paths on the apex to the app host, path and query kept", () => {
    for (const path of [
      "/sign-in?email=a%40b.c",
      "/agents",
      "/items/task/tk_1",
      "/repositories?x=1",
      "/demo/inbox",
      "/request-access",
      "/pricing",
    ]) {
      expect(hostRedirect(new URL(`https://agenticid.cloud${path}`)), path).toEqual({
        location: `https://app.agenticid.cloud${path}`,
        status: 302,
      });
    }
  });

  it("keeps API methods and credentials on the requested origin", () => {
    for (const path of ["/v1/me", "/api/me", "/api/health", "/mcp", "/git/repo/info/refs"]) {
      expect(to(`https://agenticid.cloud${path}`), path).toBeNull();
    }
  });

  it("serves the console at the root of the app host, with no redirect", () => {
    for (const path of ["/", "/?ref=x", "/inbox", "/demo", "/sign-in", "/v1/me"]) {
      expect(to(`https://app.agenticid.cloud${path}`), path).toBeNull();
    }
  });

  it("sends the retired /app paths nowhere on either host (they are a 404)", () => {
    for (const host of ["agenticid.cloud", "app.agenticid.cloud"]) {
      for (const path of ["/app", "/app/", "/app/agents"]) {
        expect(to(`https://${host}${path}`), host + path).toBeNull();
      }
    }
  });

  it("serves the developer docs on the apex under /docs, with no redirect", () => {
    for (const path of [
      "/docs",
      "/docs/",
      "/docs/cli",
      "/docs/cli/mail",
      "/docs/_next/static/a.js",
      "/docs/api-reference",
      "/docs/api-reference/assets/scalar.js",
      "/docs/getting-started",
    ]) {
      expect(to(`https://agenticid.cloud${path}`), path).toBeNull();
    }
    expect(to("https://agenticid.cloud/api/openapi.json")).toBeNull();
  });

  it("sends the old app-host /docs address to the apex docs, permanently", () => {
    for (const [from, location] of [
      ["/docs", "https://agenticid.cloud/docs"],
      ["/docs/", "https://agenticid.cloud/docs/"],
      ["/docs/api-reference", "https://agenticid.cloud/docs/api-reference"],
      ["/docs/cli?x=1", "https://agenticid.cloud/docs/cli?x=1"],
    ]) {
      expect(hostRedirect(new URL(`https://app.agenticid.cloud${from}`)), from).toEqual({
        location,
        status: 301,
      });
    }
    expect(to("https://app.agenticid.cloud/documents")).toBeNull();
  });

  it("sends the two old docs hosts to the apex docs, every path, permanently", () => {
    for (const [from, location] of [
      ["https://docs.agenticid.cloud/", "https://agenticid.cloud/docs"],
      ["https://docs.agenticid.cloud/cli", "https://agenticid.cloud/docs/cli"],
      ["https://docs.agenticid.cloud/cli/mail?x=1", "https://agenticid.cloud/docs/cli/mail?x=1"],
      ["https://api-reference.agenticid.cloud/", "https://agenticid.cloud/docs/api-reference"],
      [
        "https://api-reference.agenticid.cloud/assets/scalar.js",
        "https://agenticid.cloud/docs/api-reference/assets/scalar.js",
      ],
      [
        "https://api-reference.agenticid.cloud/api/openapi.json",
        "https://agenticid.cloud/api/openapi.json",
      ],
    ] as const) {
      expect(hostRedirect(new URL(from)), from).toEqual({ location, status: 301 });
    }
  });

  it("tells which developer site an apex address belongs to", () => {
    expect(developerSite(new URL("https://agenticid.cloud/docs"))).toBe("docs");
    expect(developerSite(new URL("https://agenticid.cloud/docs/cli"))).toBe("docs");
    expect(developerSite(new URL("https://agenticid.cloud/docs/api-reference"))).toBe(
      "api-reference",
    );
    expect(
      developerSite(new URL("https://agenticid.cloud/docs/api-reference/assets/scalar.js")),
    ).toBe("api-reference");
    expect(developerSite(new URL("https://agenticid.cloud/docs/api-referencex"))).toBe("docs");
    expect(developerSite(new URL("https://agenticid.cloud/documents"))).toBeNull();
    expect(developerSite(new URL("https://agenticid.cloud/"))).toBeNull();
    expect(developerSite(new URL("https://app.agenticid.cloud/docs"))).toBeNull();
    expect(developerSite(new URL("https://docs.agenticid.cloud/"))).toBeNull();
    expect(developerSite(new URL("https://agenticid.cloud.evil.example/docs"))).toBeNull();
  });

  it("maps a docs path to its static file", () => {
    expect(siteAssetPath("docs", "/docs")).toBe("/_sites/docs/");
    expect(siteAssetPath("docs", "/docs/")).toBe("/_sites/docs/");
    expect(siteAssetPath("docs", "/docs/cli/")).toBe("/_sites/docs/cli");
    expect(siteAssetPath("docs", "/docs/cli/mail")).toBe("/_sites/docs/cli/mail");
    expect(siteAssetPath("docs", "/docs/_next/static/a.js")).toBe("/_sites/docs/_next/static/a.js");
    expect(siteAssetPath("api-reference", "/docs/api-reference")).toBe("/_sites/api-reference/");
    expect(siteAssetPath("api-reference", "/docs/api-reference/assets/scalar.js")).toBe(
      "/_sites/api-reference/assets/scalar.js",
    );
  });

  it("leaves every other host alone", () => {
    for (const url of [
      "http://localhost:5173/anything",
      "https://preview.example.ts.net/",
      "https://agenticid.cloud.evil.example/app",
    ]) {
      expect(to(url), url).toBeNull();
    }
  });
});
