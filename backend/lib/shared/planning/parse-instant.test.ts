import { expect, it } from "vitest";

import { isoLocal } from "./iso-local";
import { parseInstant } from "./parse-instant";

it.each([
  ["2026-12-14T10:00", "2026-12-14T10:00:00+04:00"],
  [" 2026-12-14T10:00:05 ", "2026-12-14T10:00:05+04:00"],
  ["2026-12-14T06:00Z", "2026-12-14T10:00:00+04:00"],
  ["2026-12-14T08:00:00.5+02:00", "2026-12-14T10:00:00+04:00"],
])("reads %s", (text, local) => {
  const instant = parseInstant(text);
  expect(instant && isoLocal(instant)).toBe(local);
});

it.each(["", "2026-12-14", "10:00", "2026-12-14T25:00", "2026-02-31T10:00", "2026-02-31T10:00Z"])(
  "refuses %j",
  (text) => {
    expect(parseInstant(text)).toBeNull();
  },
);
