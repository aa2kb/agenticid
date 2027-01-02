import { expect, it, vi } from "vitest";

import { notFound } from "./not-found";
import { nullWhenRefused } from "./null-when-refused";

it("is silent for a refusal and logs any other failure", () => {
  const warn = vi.spyOn(console, "warn").mockReturnValue();
  expect(nullWhenRefused(notFound())).toBeNull();
  expect(warn).not.toHaveBeenCalled();
  expect(nullWhenRefused(new TypeError("no connection"))).toBeNull();
  expect(warn).toHaveBeenCalledTimes(1);
});
