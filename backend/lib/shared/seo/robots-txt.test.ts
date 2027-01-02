import { expect, it } from "vitest";

import { robotsTxt } from "./robots-txt";

it("names the sitemap on the site and lets crawlers read the app's noindex", () => {
  expect(robotsTxt("site")).toContain("Sitemap: https://agenticid.cloud/sitemap.xml");
  expect(robotsTxt("app")).not.toContain("Disallow");
});
