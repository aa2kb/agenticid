import { expect, it } from "vitest";

import { fieldRules } from "../../../tests/support/field-rules";
import { showValue } from "./show-value";

const NO_VALUES: Readonly<Record<string, string>> = {};

it("shows stored values back as the API returns them", () => {
  expect(showValue(fieldRules("decimal", { precision: 10, scale: 2 }), 1250)).toBe("12.50");
  expect(showValue(fieldRules("decimal", { scale: 0 }), -7)).toBe("-7");
  expect(showValue(fieldRules("decimal"), -5)).toBe("-0.05");
  expect(showValue(fieldRules("checkbox"), 1)).toBe(true);
  expect(showValue(fieldRules("integer"), null)).toBeNull();
  expect(showValue(fieldRules("integer"), NO_VALUES.total)).toBeNull();
  expect(showValue(fieldRules("timestamp"), 0)).toBe("1970-01-01T00:00:00.000Z");
  expect(showValue(fieldRules("email"), "a@example.com")).toBe("a@example.com");
});
