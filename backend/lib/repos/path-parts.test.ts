import { expect, it } from "vitest";

import { pathParts } from "./path-parts";

it("splits a path and drops empty names", () => {
  expect(pathParts("")).toEqual([]);
  expect(pathParts("/src//lib/a.ts/")).toEqual(["src", "lib", "a.ts"]);
});

it("refuses a path that walks up", () => {
  expect(() => pathParts("src/../secret")).toThrow("The path cannot contain . or ..");
  expect(() => pathParts("./src")).toThrow("The path cannot contain . or ..");
  expect(pathParts("..hidden")).toEqual(["..hidden"]);
});
