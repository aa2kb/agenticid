import { describe, expect, it } from "vitest";

import {
  cleanSettings,
  checkBareName,
  fullName,
  nameFromLabel,
  parseFullName,
  parseValue,
  showValue,
  SUFFIX,
  FIELD_TYPES,
} from "./fields";
import type { FieldType } from "./fields";

const rules = (type: FieldType, settings: Record<string, unknown> = {}, required = false) => {
  const cleaned = cleanSettings(type, settings);
  if (!cleaned.ok) throw new Error(cleaned.message);
  return { type, settings: cleaned.settings, required };
};

describe("names", () => {
  it("accepts bare names and rejects the reserved double underscore", () => {
    expect(checkBareName("contact_email")).toEqual({ ok: true, name: "contact_email" });
    expect(checkBareName("contact_email__email")).toMatchObject({ ok: false });
    expect(checkBareName("Contact")).toMatchObject({ ok: false });
    expect(checkBareName("_x")).toMatchObject({ ok: false });
    expect(checkBareName("x_")).toMatchObject({ ok: false });
    expect(checkBareName("a".repeat(41))).toMatchObject({ ok: false });
  });

  it("joins and splits the full key with one fixed suffix per type", () => {
    expect(new Set(Object.values(SUFFIX)).size).toBe(FIELD_TYPES.length);
    for (const type of FIELD_TYPES) {
      const key = fullName("some_field", type);
      expect(key).toBe(`some_field__${SUFFIX[type]}`);
      expect(parseFullName(key)).toEqual({ name: "some_field", type });
    }
    expect(parseFullName("some_field")).toBeNull();
    expect(parseFullName("some_field__nope")).toBeNull();
  });

  it("suggests a bare name from a label", () => {
    expect(nameFromLabel("Contact e-mail")).toBe("contact_e_mail");
    expect(nameFromLabel("  1st Café ")).toBe("st_cafe");
  });
});

describe("values", () => {
  it("validates integers, decimals exactly, emails, dates and checkboxes", () => {
    expect(parseValue(rules("integer"), 12)).toEqual({ ok: true, stored: 12 });
    expect(parseValue(rules("integer"), 1.5)).toMatchObject({ ok: false });
    expect(parseValue(rules("integer", { min: 1 }), 0)).toMatchObject({ ok: false });
    expect(parseValue(rules("decimal", { precision: 10, scale: 2 }), "12.5")).toEqual({
      ok: true,
      stored: 1250,
    });
    expect(parseValue(rules("decimal", { precision: 10, scale: 2 }), "12.555")).toMatchObject({
      ok: false,
    });
    expect(parseValue(rules("decimal", { precision: 10, scale: 2 }), 12.5)).toMatchObject({
      ok: false,
    });
    expect(parseValue(rules("email"), " A@Example.com ")).toEqual({
      ok: true,
      stored: "a@example.com",
    });
    expect(parseValue(rules("email"), "nope")).toMatchObject({ ok: false });
    expect(parseValue(rules("date"), "2026-02-30")).toMatchObject({ ok: false });
    expect(parseValue(rules("date"), "2026-12-12")).toEqual({ ok: true, stored: "2026-12-12" });
    expect(parseValue(rules("checkbox"), true)).toEqual({ ok: true, stored: 1 });
    expect(parseValue(rules("checkbox"), "yes")).toMatchObject({ ok: false });
  });

  it("enforces required and empty values, and single-select options", () => {
    expect(parseValue(rules("short_text", {}, true), null)).toMatchObject({ ok: false });
    expect(parseValue(rules("short_text"), null)).toEqual({ ok: true, stored: null });
    const select = rules("single_select", { options: [{ key: "open", label: "Open" }] });
    expect(parseValue(select, "open")).toEqual({ ok: true, stored: "open" });
    expect(parseValue(select, "closed")).toMatchObject({ ok: false });
  });

  it("shows stored values back as the API returns them", () => {
    expect(showValue(rules("decimal", { precision: 10, scale: 2 }), 1250)).toBe("12.50");
    expect(showValue(rules("checkbox"), 1)).toBe(true);
    expect(showValue(rules("integer"), null)).toBeNull();
  });
});
