import { expect, it } from "vitest";

import { siteAssetPath } from "./site-asset-path";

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
