import { expect, it } from "vitest";

import { fieldRules } from "../../../tests/support/field-rules";
import { displayValue } from "./display-value";

it("writes a value as the grid shows it", () => {
  const select = fieldRules("single_select", { options: [{ key: "open", label: "Open" }] });
  expect(displayValue(select, "open")).toBe("Open");
  expect(displayValue(select, "gone")).toBe("gone");
  expect(displayValue(fieldRules("checkbox"), true)).toBe("Yes");
  expect(displayValue(fieldRules("checkbox"), false)).toBe("No");
  expect(displayValue(fieldRules("integer"), 3)).toBe("3");
  expect(displayValue(fieldRules("integer"), null)).toBe("");
  const time = "2026-12-31T09:30:00.000Z";
  expect(displayValue(fieldRules("timestamp"), time)).toBe(new Date(time).toLocaleString());
});
