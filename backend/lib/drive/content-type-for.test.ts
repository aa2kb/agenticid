import { expect, it } from "vitest";

import { contentTypeFor, OPAQUE } from "./content-type-for";

it("knows a type by its extension, in any case", () => {
  expect(contentTypeFor("Photo.PNG")).toBe("image/png");
});

it("serves every other name as an opaque download, also one like a built-in property", () => {
  for (const name of ["page.html", "README", ".png", "x.constructor", "x.toString"]) {
    expect(contentTypeFor(name), name).toBe(OPAQUE);
  }
});
