import { expect, it } from "vitest";

import { itemPath } from "./item-path";
import { itemRef } from "./item-ref";
import { itemUrl } from "./item-url";

it("builds the link and the path", () => {
  expect(itemUrl(itemRef("task", "tk_1"))).toBe("https://app.agenticid.cloud/items/task/tk_1");
  expect(itemUrl("task/tk_1", "http://localhost")).toBe("http://localhost/items/task/tk_1");
  expect(itemPath("task/tk_1")).toBe("/items/task/tk_1");
});
