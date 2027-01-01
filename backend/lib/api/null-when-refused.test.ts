import { expect, it, vi } from "vitest";

import { nullWhenRefused } from "./null-when-refused";
import { notFound } from "./problem";

it("is silent for a refusal and logs any other failure", () => {
  const warn = vi.spyOn(console, "warn").mockReturnValue();
  expect(nullWhenRefused(notFound())).toBeNull();
  expect(warn).not.toHaveBeenCalled();
  expect(nullWhenRefused(new TypeError("no connection"))).toBeNull();
  expect(warn).toHaveBeenCalledTimes(1);
});
