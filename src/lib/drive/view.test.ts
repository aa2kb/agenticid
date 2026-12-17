import { beforeEach, describe, expect, it } from "vitest";
import { chooseView, isViewMode, readView, resetView } from "./view";

const KEY = "agenticid.drive.view";

beforeEach(() => {
  window.localStorage.clear();
  resetView();
});

describe("drive view mode", () => {
  it("starts as the grid", () => {
    expect(readView()).toBe("grid");
  });

  it("knows the three views", () => {
    expect(["grid", "list", "column"].every(isViewMode)).toBe(true);
    expect(isViewMode("tiles")).toBe(false);
    expect(isViewMode(null)).toBe(false);
  });

  it("keeps the chosen view while browsing, and across a reload", () => {
    chooseView("list");
    expect(readView()).toBe("list");
    expect(window.localStorage.getItem(KEY)).toBe("list");
    resetView();
    expect(readView()).toBe("list");
  });

  it("ignores a saved value that is not a view", () => {
    window.localStorage.setItem(KEY, "gallery");
    resetView();
    expect(readView()).toBe("grid");
  });
});
