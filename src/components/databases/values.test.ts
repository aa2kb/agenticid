import { describe, expect, it } from "vitest";
import type { FieldDef } from "@/lib/databases/fields";
import type { Row } from "@/lib/databases/types";
import { changedKeys, checkDraft, draftFor, errorForField, formatBytes, rowsLabel, toLocalInput, toValue } from "./values";

const field = (partial: Partial<FieldDef> & Pick<FieldDef, "name" | "type" | "key">): FieldDef => ({
  id: `f_${partial.name}`,
  label: partial.name,
  required: false,
  default: null,
  settings: {},
  position: 0,
  archived: false,
  ...partial,
});

const name = field({ name: "name", type: "short_text", key: "name__text", label: "Name", required: true, settings: { maxLength: 20 } });
const units = field({ name: "units", type: "integer", key: "units__integer", label: "Units", settings: { min: 0 } });
const price = field({ name: "price", type: "decimal", key: "price__decimal", label: "Price", settings: { precision: 10, scale: 2 } });
const paid = field({ name: "paid", type: "checkbox", key: "paid__checkbox", label: "Paid" });
const fields = [name, units, price, paid];

const row: Row = { id: "r1", version: 3, createdAt: 1, updatedAt: 2, createdBy: "ag_1", updatedBy: "ag_1", archivedAt: null, data: { name__text: "Widget", units__integer: 12, price__decimal: "12.50", paid__checkbox: true } };

describe("formatting", () => {
  it("writes bytes in binary units", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.5 KiB");
    expect(formatBytes(10 * 1024 ** 3)).toBe("10 GiB");
  });

  it("writes the row range", () => {
    expect(rowsLabel(50, 25000)).toBe("1-50 of 25,000 rows");
    expect(rowsLabel(1, 1)).toBe("1 row");
    expect(rowsLabel(0, 0)).toBe("No rows");
    expect(rowsLabel(30, 30)).toBe("30 rows");
  });
});

describe("row forms", () => {
  it("starts a row from the defaults and an edit from the row", () => {
    expect(draftFor(fields)).toEqual({ name__text: "", units__integer: "", price__decimal: "", paid__checkbox: false });
    expect(draftFor(fields, row)).toEqual({ name__text: "Widget", units__integer: "12", price__decimal: "12.50", paid__checkbox: true });
  });

  it("turns inputs into JSON values", () => {
    expect(toValue(units, " 7 ")).toBe(7);
    expect(toValue(units, "7.5")).toBe("7.5");
    expect(toValue(units, "")).toBeNull();
    expect(toValue(price, " 3.10 ")).toBe("3.10");
    expect(toValue(paid, true)).toBe(true);
    expect(toValue(paid, "")).toBe(false);
    expect(toValue({ ...name, type: "timestamp" }, "2026-12-31T09:30")).toBe(new Date("2026-12-31T09:30").toISOString());
    expect(toLocalInput(new Date("2026-12-31T09:30").toISOString())).toBe("2026-12-31T09:30");
  });

  it("checks with the server's rules and names the field by label", () => {
    const bad = checkDraft(fields, { name__text: "", units__integer: "-3", price__decimal: "1.234", paid__checkbox: false });
    expect(bad.errors.name__text).toBe("Name is required");
    expect(bad.errors.units__integer).toBe("Units must be at least 0");
    expect(bad.errors.price__decimal).toContain("Price has more than 2 decimal places");
  });

  it("leaves empty fields out of a new row so defaults apply, and sends only the changed ones of an edit", () => {
    const fresh = checkDraft(fields, { name__text: "Gadget", units__integer: "", price__decimal: "", paid__checkbox: false });
    expect(fresh.errors).toEqual({});
    expect(fresh.data).toEqual({ name__text: "Gadget", paid__checkbox: false });

    const draft = { ...draftFor(fields, row), units__integer: "" };
    const changed = changedKeys(fields, row, draft);
    expect([...changed]).toEqual(["units__integer"]);
    expect(checkDraft(fields, draft, changed)).toEqual({ data: { units__integer: null }, errors: {} });
  });

  it("puts a server refusal on the field it names", () => {
    expect(errorForField(fields, "units__integer must be a whole number")).toEqual({ key: "units__integer", message: "Units must be a whole number" });
    expect(errorForField(fields, "nothing here")).toBeNull();
  });
});
