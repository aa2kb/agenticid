import { expect, it } from "vitest";

import { fieldRules } from "../../../tests/support/field-rules";
import { parseValue } from "./parse-value";

const MONEY = { precision: 10, scale: 2 };

it("validates integers and decimals exactly", () => {
  expect(parseValue(fieldRules("integer"), 12)).toEqual({ ok: true, stored: 12 });
  expect(parseValue(fieldRules("integer"), 1.5)).toMatchObject({ ok: false });
  expect(parseValue(fieldRules("integer", { min: 1 }), 0)).toMatchObject({ ok: false });
  const money = fieldRules("decimal", MONEY);
  expect(parseValue(money, "12.5")).toEqual({ ok: true, stored: 1250 });
  expect(parseValue(money, "12.555")).toMatchObject({ ok: false });
  expect(parseValue(money, 12.5)).toMatchObject({ ok: false });
});

it("validates emails, dates and checkboxes", () => {
  expect(parseValue(fieldRules("email"), " A@Example.com ")).toEqual({
    ok: true,
    stored: "a@example.com",
  });
  expect(parseValue(fieldRules("email"), "nope")).toMatchObject({ ok: false });
  expect(parseValue(fieldRules("date"), "2026-02-30")).toMatchObject({ ok: false });
  expect(parseValue(fieldRules("date"), "2026-12-12")).toEqual({
    ok: true,
    stored: "2026-12-12",
  });
  expect(parseValue(fieldRules("checkbox"), true)).toEqual({ ok: true, stored: 1 });
  expect(parseValue(fieldRules("checkbox"), false)).toEqual({ ok: true, stored: 0 });
  expect(parseValue(fieldRules("checkbox"), "yes")).toMatchObject({ ok: false });
});

it("enforces required and empty values, and single-select options", () => {
  const needed = { ...fieldRules("short_text"), required: true };
  expect(parseValue(needed, null)).toMatchObject({ ok: false });
  expect(parseValue(fieldRules("short_text"), null)).toEqual({ ok: true, stored: null });
  const select = fieldRules("single_select", { options: [{ key: "open", label: "Open" }] });
  expect(parseValue(select, "open")).toEqual({ ok: true, stored: "open" });
  expect(parseValue(select, "closed")).toMatchObject({ ok: false });
});

it("stores phones, web addresses, times and ids in one form", () => {
  expect(parseValue(fieldRules("phone"), " +1 (415) 555-0123 ")).toEqual({
    ok: true,
    stored: "+14155550123",
  });
  expect(parseValue(fieldRules("url"), "HTTPS://Example.com")).toEqual({
    ok: true,
    stored: "https://example.com/",
  });
  expect(parseValue(fieldRules("timestamp"), "2026-12-31 09:30Z")).toEqual({
    ok: true,
    stored: Date.UTC(2026, 11, 31, 9, 30),
  });
  expect(parseValue(fieldRules("person"), "ag_1")).toEqual({ ok: true, stored: "ag_1" });
  expect(parseValue(fieldRules("relation", { table: "orders" }), "row_1")).toEqual({
    ok: true,
    stored: "row_1",
  });
});
