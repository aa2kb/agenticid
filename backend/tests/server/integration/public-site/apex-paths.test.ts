import { readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { APP_SECTIONS } from "@/lib/hosts/app-sections";
import { hostRedirect } from "@/lib/hosts/host-redirect";

/**
 * The apex serves the landing site (the landing Worker's pages, LANDING) and answers an unknown path with a real 404; a path in an app
 * section goes to the app host. So every top-level page or route folder must be a landing page, an app section, or a file
 * with an extension: a new top-level page that is none of these would be a public page nobody listed (or an app page the apex
 * would 404). This test fails until the new page is placed in one of them (backend/lib/shared/hosts/).
 */
const LANDING = ["about", "notes", "blog"];
const NOT_PAGES: ReadonlySet<string> = new Set(["layout", "_not-found", "index"]);

const top = (dir: string): string[] =>
  readdirSync(join(import.meta.dirname, "../../../..", dir))
    .map((name) => name.replace(/\.server\.ts$/, "").replace(/\.tsx?$/, ""))
    .filter((name) => !NOT_PAGES.has(name) && !name.includes("."));

describe("apex paths", () => {
  it("places every top-level page and route folder as a landing page or an app section", () => {
    for (const name of new Set([...top("pages"), ...top("routes")])) {
      expect(
        LANDING.includes(name) || APP_SECTIONS.includes(name),
        `/${name} is neither a landing page nor an app section (backend/lib/shared/hosts/)`,
      ).toBe(true);
    }
  });

  it("sends each app section to the app host and serves each landing page on the apex", () => {
    for (const name of APP_SECTIONS) {
      if (["api", "v1", "mcp", "git"].includes(name)) {
        expect(hostRedirect(new URL(`https://agenticid.cloud/${name}`))).toBeNull();
        continue;
      }
      expect(hostRedirect(new URL(`https://agenticid.cloud/${name}`))?.location, name).toBe(
        `https://app.agenticid.cloud/${name}`,
      );
    }
    for (const name of LANDING) {
      expect(hostRedirect(new URL(`https://agenticid.cloud/${name}`)), name).toBeNull();
    }
    // There is no /app section: the console is at the app host's root, and /app is a 404 on both hosts.
    for (const host of ["agenticid.cloud", "app.agenticid.cloud"]) {
      for (const path of ["/app", "/app/inbox"]) {
        expect(hostRedirect(new URL(`https://${host}${path}`)), host + path).toBeNull();
      }
    }
  });
});
