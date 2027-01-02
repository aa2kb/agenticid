import { expect, it } from "vitest";

import { isAppHost } from "./is-app-host";
import { isSiteHost } from "./is-site-host";

it("compares the whole host name", () => {
  const app = new URL("https://app.agenticid.cloud/agents");
  const site = new URL("https://agenticid.cloud/docs");
  const other = new URL("https://app.agenticid.cloud.evil.example/");
  expect([app, site, other].map((url) => isAppHost(url))).toEqual([true, false, false]);
  expect([app, site, other].map((url) => isSiteHost(url))).toEqual([false, true, false]);
});
