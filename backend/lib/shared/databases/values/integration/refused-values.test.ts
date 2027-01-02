import { expect, it } from "vitest";

import type { Rules } from "@/lib/databases/field-def";
import { parseValue } from "@/lib/databases/parse-value";

import { fieldRules } from "../../../../../tests/support/field-rules";

const PHONE = "must be an international phone number";
const TIME = "must be a date and time with a time zone, like 2026-12-31T09:30:00Z";
const WEB = "must be a web address starting with http:// or https://";
const MONEY = { precision: 4, scale: 2, min: "-1.50", max: "12.00" };
const STATES = { options: ["Open", "On hold"] };

type Refusal = [Rules, unknown, string];

it.each<Refusal>([
  [fieldRules("short_text"), 1, "must be text"],
  [fieldRules("short_text", { maxLength: 2 }), "abc", "can have up to 2 characters"],
  [fieldRules("short_text"), "a\nb", "must be one line; use a long text field for several lines"],
  [fieldRules("integer"), "1", "must be a whole number"],
  [fieldRules("integer", { min: 1 }), 0, "must be at least 1"],
  [fieldRules("integer", { max: 5 }), 6, "must be at most 5"],
  [fieldRules("decimal", MONEY), 1, 'must be a decimal written as text, like "12.50"'],
  [fieldRules("decimal", MONEY), "1,5", 'must be a decimal written as text, like "12.50"'],
  [fieldRules("decimal", MONEY), "1.555", "has more than 2 decimal places"],
  [fieldRules("decimal", MONEY), "123", "has more than 2 digits before the decimal point"],
  [fieldRules("decimal", { precision: 18, scale: 0 }), "9".repeat(18), "is too large"],
  [fieldRules("decimal", MONEY), "-1.51", "must be at least -1.50"],
  [fieldRules("decimal", MONEY), "12.01", "must be at most 12.00"],
  [fieldRules("email"), 1, "must be an email address"],
  [fieldRules("email"), "a@b", "must be an email address like name@example.com"],
  [
    fieldRules("email"),
    `${"a".repeat(250)}@b.co`,
    "must be an email address like name@example.com",
  ],
  [fieldRules("phone"), 1, `${PHONE} like +14155550123`],
  [fieldRules("phone"), "4155550123", `${PHONE} starting with +, like +14155550123`],
  [fieldRules("phone"), "+1415x", `${PHONE} starting with +, like +14155550123`],
  [fieldRules("phone"), "+1234567", `${PHONE} with 8 to 15 digits`],
  [fieldRules("phone"), "+1234567890123456", `${PHONE} with 8 to 15 digits`],
  [fieldRules("phone"), "+01234567", `${PHONE} with 8 to 15 digits`],
  [fieldRules("url"), 1, WEB],
  [fieldRules("url"), "example.com", WEB],
  [fieldRules("url"), "ftp://example.com", "must start with http:// or https://"],
  [fieldRules("url"), `https://example.com/${"a".repeat(2000)}`, "can have up to 2000 characters"],
  [fieldRules("date"), 20_261_231, "must be a date like 2026-12-31"],
  [fieldRules("date"), "31-12-2026", "must be a date like 2026-12-31"],
  [fieldRules("date"), "2026-02-30", "is not a real date"],
  [fieldRules("timestamp"), 1, TIME],
  [fieldRules("timestamp"), "2026-12-31T09:30:00", TIME],
  [fieldRules("timestamp"), "2026-13-31T09:30:00Z", "is not a real date and time"],
  [fieldRules("checkbox"), 1, "must be true or false"],
  [fieldRules("single_select", STATES), "closed", "must be one of: open, on-hold"],
  [fieldRules("person"), "", "must be the id of an agent (ag_…)"],
  [fieldRules("relation", { table: "orders" }), 1, "must be the id of a row in orders"],
])("refuses with the rules %j the value %j", (rules, value, message) => {
  expect(parseValue(rules, value)).toEqual({ ok: false, message });
});

it("refuses an empty value in a required field", () => {
  const needed = { ...fieldRules("long_text"), required: true };
  expect(parseValue(needed, null)).toEqual({ ok: false, message: "is required" });
  expect(parseValue(needed, " ")).toEqual({
    ok: false,
    message: "is required and cannot be blank",
  });
});
