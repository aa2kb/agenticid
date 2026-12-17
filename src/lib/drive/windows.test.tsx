import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { centred, createWindowStore, fit, minimizedTabs, useWindows, visibleWindows, windowId } from "./windows";
import type { DriveNode } from "./types";

const view = { width: 1000, height: 700 };
const node = (id: string, name = `${id}.md`): DriveNode =>
  ({ id, name, kind: "file", parentId: null, contentType: "text/markdown", sizeBytes: 10, updatedAt: "2026-12-08T10:00:00Z" }) as unknown as DriveNode;

const open = (store: ReturnType<typeof createWindowStore>, id: string, v = view) => store.open("ada", "drv", node(id), v);

describe("window store", () => {
  it("opens the first window in the middle of the viewport", () => {
    const store = createWindowStore();
    open(store, "a");
    const [win] = store.get();
    expect(win).toMatchObject({ width: 640, height: 480, x: 180, y: 110, mode: "normal" });
  });

  it("never opens larger than a small viewport, or outside it", () => {
    const store = createWindowStore();
    open(store, "a", { width: 320, height: 500 });
    const [win] = store.get();
    expect(win.width).toBeLessThanOrEqual(320);
    expect(win.x).toBeGreaterThanOrEqual(0);
    expect(win.x + win.width).toBeLessThanOrEqual(320);
    expect(win.y + win.height).toBeLessThanOrEqual(500);
  });

  it("cascades several windows so each stays visible", () => {
    const store = createWindowStore();
    open(store, "a");
    open(store, "b");
    const [a, b] = store.get();
    expect(b.x).toBeGreaterThan(a.x);
    expect(b.y).toBeGreaterThan(a.y);
  });

  it("brings a window forward when it is focused, and opening a file again focuses its window", () => {
    const store = createWindowStore();
    open(store, "a");
    open(store, "b");
    expect(visibleWindows(store.get()).map((w) => w.node.id)).toEqual(["a", "b"]);
    open(store, "a");
    expect(store.get()).toHaveLength(2);
    expect(visibleWindows(store.get()).map((w) => w.node.id)).toEqual(["b", "a"]);
  });

  it("moves and resizes inside the viewport", () => {
    const store = createWindowStore();
    const id = open(store, "a");
    store.move(id, -50, 9999, view);
    let win = store.get()[0];
    expect(win.x).toBe(0);
    expect(win.y).toBe(view.height - win.height);
    store.resize(id, 50, 50, view);
    win = store.get()[0];
    expect(win.width).toBe(280);
    expect(win.height).toBe(200);
  });

  it("maximizes and restores to the earlier box", () => {
    const store = createWindowStore();
    const id = open(store, "a");
    store.move(id, 100, 60, view);
    const before = store.get()[0];
    store.maximize(id, view);
    expect(store.get()[0]).toMatchObject({ mode: "maximized", x: 0, y: 0, width: 1000, height: 700 });
    store.toggleMaximize(id, view);
    expect(store.get()[0]).toMatchObject({ mode: "normal", x: before.x, y: before.y, width: before.width, height: before.height });
  });

  it("minimizes to a tab and restores from it, back to a maximized window if it was one", () => {
    const store = createWindowStore();
    const a = open(store, "a");
    const b = open(store, "b");
    store.minimize(a);
    store.minimize(b);
    expect(visibleWindows(store.get())).toHaveLength(0);
    expect(minimizedTabs(store.get()).map((w) => w.node.id)).toEqual(["a", "b"]);
    store.focus(a);
    expect(minimizedTabs(store.get()).map((w) => w.node.id)).toEqual(["b"]);
    store.maximize(b, view);
    store.minimize(b);
    store.focus(b);
    expect(store.get().find((w) => w.id === b)?.mode).toBe("maximized");
  });

  it("reopening a minimized file brings it out of its tab", () => {
    const store = createWindowStore();
    const id = open(store, "a");
    store.minimize(id);
    open(store, "a");
    expect(minimizedTabs(store.get())).toHaveLength(0);
    expect(visibleWindows(store.get())).toHaveLength(1);
  });

  it("closes a window", () => {
    const store = createWindowStore();
    const id = open(store, "a");
    store.close(id);
    expect(store.get()).toEqual([]);
  });

  it("brings every window back inside a narrower viewport", () => {
    const store = createWindowStore();
    open(store, "a");
    const b = open(store, "b");
    store.maximize(b, view);
    store.clampAll({ width: 360, height: 600 });
    for (const win of store.get()) {
      expect(win.x).toBeGreaterThanOrEqual(0);
      expect(win.x + win.width).toBeLessThanOrEqual(360);
      expect(win.y + win.height).toBeLessThanOrEqual(600);
    }
    store.restore(b, { width: 360, height: 600 });
    expect(store.get().find((w) => w.id === b)!.width).toBeLessThanOrEqual(360);
  });

  it("identifies a window by agent, drive and file", () => {
    expect(windowId("ada", "drv", "n1")).toBe("ada:drv:n1");
    const store = createWindowStore();
    store.open("ada", "drv", node("n1"), view);
    store.open("bob", "drv", node("n1"), view);
    expect(store.get()).toHaveLength(2);
  });
});

describe("window geometry", () => {
  it("centres a box and fits one into a viewport", () => {
    expect(centred({ width: 1000, height: 700 }, 0)).toEqual({ width: 640, height: 480, x: 180, y: 110 });
    expect(fit({ x: 900, y: 650, width: 640, height: 480 }, view)).toEqual({ x: 360, y: 220, width: 640, height: 480 });
  });
});

function Count({ store }: { store: ReturnType<typeof createWindowStore> }) {
  const all = useWindows(store);
  return <p data-testid="count">{all.map((w) => `${w.node.name}:${w.mode}`).join(",")}</p>;
}

describe("window state across the screen leaving and returning", () => {
  it("keeps windows, positions and states while no screen is mounted", () => {
    const store = createWindowStore();
    const first = render(<Count store={store} />);
    act(() => void open(store, "a"));
    act(() => store.minimize(windowId("ada", "drv", "a")));
    expect(screen.getByTestId("count").textContent).toBe("a.md:minimized");
    const placed = store.get()[0];
    // Leaving Drive unmounts the screen; the store lives on.
    first.unmount();
    act(() => void open(store, "b"));
    // Returning mounts a new screen on the same store.
    render(<Count store={store} />);
    expect(screen.getByTestId("count").textContent).toBe("a.md:minimized,b.md:normal");
    expect(store.get()[0]).toMatchObject({ x: placed.x, y: placed.y, width: placed.width, height: placed.height });
  });
});
