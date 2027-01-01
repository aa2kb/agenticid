import { expect, it } from "vitest";

import { writeTime } from "./write-time";

it("shows hours and minutes, with or without milliseconds", () => {
  expect(writeTime("2026-12-09T12:14:33.000Z")).toBe("2026-12-09 12:14Z");
  expect(writeTime("2026-12-09T12:14:33Z")).toBe("2026-12-09 12:14Z");
});
