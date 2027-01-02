import { expect, it } from "vitest";

import { authNavAction } from "./auth-nav-action";

it("shows Log in to visitors and Open app to signed-in users", () => {
  const unknown: { isSignedIn?: boolean } = {};
  expect(authNavAction(false)).toEqual({ name: "Log in", href: "/sign-in" });
  expect(authNavAction(unknown.isSignedIn)).toEqual({ name: "Log in", href: "/sign-in" });
  expect(authNavAction(true)).toEqual({ name: "Open app", href: "https://app.agenticid.cloud/" });
});
