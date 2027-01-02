import { expect, it } from "vitest";

import { headMeta } from "../../../tests/support/head-meta";
import { notFoundHead } from "./pages";

it("marks an unknown page noindex and gives it no canonical address", () => {
  expect(headMeta(notFoundHead(), "robots")).toBe("noindex, nofollow");
  expect(notFoundHead().link).toEqual([]);
});
