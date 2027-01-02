import { expect, it } from "vitest";

import { isRetiredAppPath } from "./is-retired-app-path";

it.each(["/app", "/app/", "/app/agents"])("finds the retired %s", (path) => {
  expect(isRetiredAppPath(path)).toBe(true);
});

it.each(["/", "/apple", "/agents/app", "app"])("leaves %s alone", (path) => {
  expect(isRetiredAppPath(path)).toBe(false);
});
