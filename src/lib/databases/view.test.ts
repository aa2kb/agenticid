import { describe, expect, it } from "vitest";
import { EMPTY_VIEW, clampWidth, filterParam, filterParams, moveTo, moveKey, nextSort, operatorsFor, orderKeys, readView, resetView, sortParam, viewKey, writeView } from "./view";

const memory = () => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
};

describe("column view storage", () => {
  it("keys the view by database and table, not by agent", () => {
    expect(viewKey("dbs_1", "orders")).toContain("dbs_1:orders");
    expect(viewKey("dbs_1", "orders")).not.toBe(viewKey("dbs_1", "items"));
  });

  it("saves, reads and resets", () => {
    const store = memory();
    writeView("dbs_1", "orders", { order: ["b__text", "a__text"], widths: { a__text: 300 } }, store);
    expect(readView("dbs_1", "orders", store)).toEqual({ order: ["b__text", "a__text"], widths: { a__text: 300 } });
    expect(readView("dbs_1", "items", store)).toEqual(EMPTY_VIEW);
    resetView("dbs_1", "orders", store);
    expect(readView("dbs_1", "orders", store)).toEqual(EMPTY_VIEW);
  });

  it("stores nothing for an empty view", () => {
    const store = memory();
    writeView("dbs_1", "orders", { order: [], widths: {} }, store);
    expect(store.data.size).toBe(0);
  });

  it("ignores damaged entries and clamps widths", () => {
    const store = memory();
    store.setItem(viewKey("d", "t"), "{not json");
    expect(readView("d", "t", store)).toEqual(EMPTY_VIEW);
    store.setItem(viewKey("d", "t"), JSON.stringify({ order: ["a", 3, "b"], widths: { a: 5, b: 99999, c: "wide" } }));
    expect(readView("d", "t", store)).toEqual({ order: ["a", "b"], widths: { a: 96, b: 640 } });
    expect(readView("d", "t", null)).toEqual(EMPTY_VIEW);
    expect(clampWidth(200.4)).toBe(200);
  });
});

describe("column order", () => {
  it("applies the saved order, drops removed fields and appends new ones", () => {
    expect(orderKeys(["a", "b", "c"], ["c", "x", "a"])).toEqual(["c", "a", "b"]);
    expect(orderKeys(["a", "b"], [])).toEqual(["a", "b"]);
    expect(orderKeys(["a", "b"], ["b", "b"])).toEqual(["b", "a"]);
  });

  it("moves a column one place or before another", () => {
    expect(moveKey(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveKey(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
    expect(moveKey(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
    expect(moveTo(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
    expect(moveTo(["a", "b", "c"], "a", "c")).toEqual(["b", "c", "a"]);
  });
});

describe("sort and filter parameters", () => {
  it("cycles ascending, descending, none", () => {
    const first = nextSort(null, "name__text");
    expect(first).toEqual({ key: "name__text", desc: false });
    const second = nextSort(first, "name__text");
    expect(sortParam(second)).toBe("-name__text");
    expect(nextSort(second, "name__text")).toBeNull();
    expect(sortParam(nextSort(second, "other__text"))).toBe("other__text");
    expect(sortParam(null)).toBeNull();
  });

  it("writes filters the way the API reads them", () => {
    expect(filterParam({ id: "1", key: "status__select", op: "eq", value: " open " })).toBe("status__select:eq:open");
    expect(filterParam({ id: "1", key: "note__text", op: "empty", value: "ignored" })).toBe("note__text:empty");
    expect(filterParam({ id: "1", key: "t__text", op: "eq", value: "a:b" })).toBe("t__text:eq:a:b");
  });

  it("skips filters that are not complete", () => {
    expect(
      filterParams([
        { id: "1", key: "a__text", op: "contains", value: "" },
        { id: "2", key: "a__text", op: "notempty", value: "" },
        { id: "3", key: "", op: "eq", value: "x" },
      ]),
    ).toEqual(["a__text:notempty"]);
  });

  it("offers only the operators the API accepts for a type", () => {
    expect(operatorsFor("short_text")).toContain("contains");
    expect(operatorsFor("integer")).not.toContain("contains");
    expect(operatorsFor("integer")).toContain("gte");
    expect(operatorsFor("checkbox")).not.toContain("gt");
    expect(operatorsFor("single_select")).toEqual(["eq", "neq", "in", "empty", "notempty"]);
  });
});
