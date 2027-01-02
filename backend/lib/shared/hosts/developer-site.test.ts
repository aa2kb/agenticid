import { expect, it } from "vitest";

import { developerSite } from "./developer-site";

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
