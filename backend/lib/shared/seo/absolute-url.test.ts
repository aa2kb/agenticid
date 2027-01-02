import { expect, it } from "vitest";

import { absoluteUrl } from "./absolute-url";

it("puts a path on the apex and leaves a full address alone", () => {
  expect(absoluteUrl("/blog")).toBe("https://agenticid.cloud/blog");
  expect(absoluteUrl("/")).toBe("https://agenticid.cloud");
  expect(absoluteUrl("https://images.example/a.png")).toBe("https://images.example/a.png");
});
