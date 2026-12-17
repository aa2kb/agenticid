import { describe, expect, it } from "vitest";
import type { FieldDef } from "@/lib/databases/fields";
import { blankField, buildField, draftOf, patchOf, previewKey } from "./field-draft";

const stored = (over: Partial<FieldDef>): FieldDef => ({ id: "fld_1", name: "status", type: "single_select", key: "status__select", label: "Status", required: false, default: null, settings: { options: [{ key: "open", label: "Open" }, { key: "in-progress", label: "In progress" }] }, position: 1, archived: false, ...over });

describe("field drafts", () => {
  it("builds the input from a bare name and a type, and shows the full key", () => {
    const built = buildField({ ...blankField(), name: "contact_email", type: "email", label: "Contact", required: true });
    expect(built).toEqual({ ok: true, key: "contact_email__email", input: { name: "contact_email", type: "email", required: true, label: "Contact", settings: {} } });
  });

  it("refuses a name with __ in the server's words", () => {
    const built = buildField({ ...blankField(), name: "units__integer", type: "integer" });
    expect(built.ok).toBe(false);
    expect(!built.ok && built.message).toContain('contains "__", which is reserved');
  });

  it("suggests the name from the label when the name is empty", () => {
    expect(previewKey({ ...blankField(), label: "Unit price", type: "decimal" })).toBe("unit_price__decimal");
    expect(previewKey({ ...blankField(), name: "Bad Name" })).toBeNull();
  });

  it("sends settings of the chosen type only", () => {
    const built = buildField({ ...blankField(), name: "units", type: "integer", min: "0", max: "10", maxLength: "5" });
    expect(built.ok && built.input.settings).toEqual({ min: 0, max: 10 });
    const select = buildField({ ...blankField(), name: "status", type: "single_select", options: "Open\nIn progress\n" });
    expect(select.ok && select.input.settings).toEqual({ options: [{ key: "open", label: "Open" }, { key: "in-progress", label: "In progress" }] });
  });

  it("explains settings that cannot work", () => {
    expect(buildField({ ...blankField(), name: "units", type: "integer", min: "x" })).toEqual({ ok: false, message: "Minimum must be a whole number" });
    expect(buildField({ ...blankField(), name: "status", type: "single_select" }).ok).toBe(false);
    expect(buildField({ ...blankField(), name: "owner", type: "relation" }).ok).toBe(false);
    expect(buildField({ ...blankField(), name: "units", type: "integer", min: "9", max: "1" }).ok).toBe(false);
  });
});

describe("editing a field", () => {
  it("sends nothing when nothing changed", () => {
    const field = stored({});
    expect(patchOf(field, draftOf(field))).toEqual({ ok: true, patch: {} });
  });

  it("sends only the differences and refuses __ in a new name", () => {
    const field = stored({});
    expect(patchOf(field, { ...draftOf(field), name: "stage", required: true })).toEqual({ ok: true, patch: { name: "stage", required: true } });
    const bad = patchOf(field, { ...draftOf(field), name: "stage__select" });
    expect(bad.ok).toBe(false);
  });

  it("keeps the key of an option whose label stays", () => {
    const field = stored({});
    const result = patchOf(field, { ...draftOf(field), options: "Open\nDone" });
    expect(result.ok && result.patch.settings).toEqual({ options: [{ key: "open", label: "Open" }, { key: "done", label: "Done" }] });
  });
});
