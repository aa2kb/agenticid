/**
 * Floating preview windows. The state lives here, outside React: every console screen mounts its own frame, so
 * leaving Drive unmounts the screen; the windows come back with their place and state when the person returns.
 */
import { useSyncExternalStore } from "react";
import type { DriveNode } from "./types";

export type WindowMode = "normal" | "maximized" | "minimized";
export type Viewport = { width: number; height: number };
type Box = { x: number; y: number; width: number; height: number };

export type PreviewWindow = Box & {
  /** agent:drive:node, so opening the same file again focuses its window. */
  id: string;
  agent: string;
  driveId: string;
  node: DriveNode;
  mode: WindowMode;
  /** What "restore" returns a minimized window to. */
  from: "normal" | "maximized";
  /** The box a maximized window goes back to. */
  normal: Box;
  /** Higher is in front. */
  z: number;
  /** Order of minimizing, for the tabs. */
  tab: number;
};

export const MIN_WIDTH = 280;
export const MIN_HEIGHT = 200;
const DEFAULT_WIDTH = 640;
const DEFAULT_HEIGHT = 480;
/** A window never touches the very edge of a small screen. */
const MARGIN = 8;
const CASCADE = 28;

export const windowId = (agent: string, driveId: string, nodeId: string) => `${agent}:${driveId}:${nodeId}`;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/** Fit a box inside the viewport: no bigger than it, no part of it outside. */
export function fit(box: Box, view: Viewport): Box {
  const width = clamp(box.width, Math.min(MIN_WIDTH, view.width), view.width);
  const height = clamp(box.height, Math.min(MIN_HEIGHT, view.height), view.height);
  return { width, height, x: clamp(box.x, 0, view.width - width), y: clamp(box.y, 0, view.height - height) };
}

/** First size of a window, and the middle of the viewport (shifted a little for each window already open). */
export function centred(view: Viewport, open: number): Box {
  const width = Math.min(DEFAULT_WIDTH, view.width - MARGIN * 2);
  const height = Math.min(DEFAULT_HEIGHT, view.height - MARGIN * 2);
  const shift = (open % 6) * CASCADE;
  return fit({ width, height, x: (view.width - width) / 2 + shift, y: (view.height - height) / 2 + shift }, view);
}

const currentViewport = (): Viewport =>
  typeof window === "undefined" ? { width: 1280, height: 800 } : { width: window.innerWidth, height: window.innerHeight };

export function createWindowStore() {
  let windows: PreviewWindow[] = [];
  let top = 0;
  let tabs = 0;
  const listeners = new Set<() => void>();

  const set = (next: PreviewWindow[]) => {
    windows = next;
    listeners.forEach((listen) => listen());
  };
  const change = (id: string, update: (w: PreviewWindow) => PreviewWindow) =>
    set(windows.map((w) => (w.id === id ? update(w) : w)));
  const find = (id: string) => windows.find((w) => w.id === id);

  return {
    get: () => windows,
    subscribe(listen: () => void) {
      listeners.add(listen);
      return () => void listeners.delete(listen);
    },

    /** Open a file's window, or bring its window forward (and back from the tabs) when it is open already. */
    open(agent: string, driveId: string, node: DriveNode, view: Viewport = currentViewport()) {
      const id = windowId(agent, driveId, node.id);
      const existing = find(id);
      if (existing) {
        this.focus(id);
        return id;
      }
      const box = centred(view, windows.filter((w) => w.mode !== "minimized").length);
      set([...windows, { ...box, id, agent, driveId, node, mode: "normal", from: "normal", normal: box, z: ++top, tab: 0 }]);
      return id;
    },

    /** In front; a minimized window comes back from its tab. */
    focus(id: string) {
      if (!find(id)) return;
      change(id, (w) => ({ ...w, mode: w.mode === "minimized" ? w.from : w.mode, z: ++top }));
    },

    move(id: string, x: number, y: number, view: Viewport = currentViewport()) {
      change(id, (w) => (w.mode === "normal" ? { ...w, ...fit({ ...w, x, y }, view), normal: fit({ ...w, x, y }, view) } : w));
    },

    resize(id: string, width: number, height: number, view: Viewport = currentViewport()) {
      change(id, (w) => (w.mode === "normal" ? { ...w, ...fit({ ...w, width, height }, view), normal: fit({ ...w, width, height }, view) } : w));
    },

    maximize(id: string, view: Viewport = currentViewport()) {
      change(id, (w) => ({ ...w, mode: "maximized", from: "maximized", z: ++top, x: 0, y: 0, width: view.width, height: view.height }));
    },

    /** Back to the size and place it had before maximizing. */
    restore(id: string, view: Viewport = currentViewport()) {
      change(id, (w) => ({ ...w, ...fit(w.normal, view), mode: "normal", from: "normal", z: ++top }));
    },

    toggleMaximize(id: string, view: Viewport = currentViewport()) {
      const w = find(id);
      if (!w) return;
      if (w.mode === "maximized") this.restore(id, view);
      else this.maximize(id, view);
    },

    minimize(id: string) {
      change(id, (w) => (w.mode === "minimized" ? w : { ...w, from: w.mode === "maximized" ? "maximized" : "normal", mode: "minimized", tab: ++tabs }));
    },

    close(id: string) {
      set(windows.filter((w) => w.id !== id));
    },

    /** The viewport changed (rotation, narrow screen): bring every window back inside it. */
    clampAll(view: Viewport = currentViewport()) {
      set(
        windows.map((w) => {
          const normal = fit(w.normal, view);
          return w.mode === "maximized" ? { ...w, normal, x: 0, y: 0, width: view.width, height: view.height } : { ...w, normal, ...fit(w, view) };
        }),
      );
    },

    /** Test hook. */
    reset() {
      windows = [];
      top = 0;
      tabs = 0;
      listeners.forEach((listen) => listen());
    },
  };
}

export const windowStore = createWindowStore();

const empty: PreviewWindow[] = [];

export function useWindows(store: ReturnType<typeof createWindowStore> = windowStore) {
  return useSyncExternalStore(store.subscribe, store.get, () => empty);
}

/** Windows that are open on screen, back to front. */
export const visibleWindows = (all: PreviewWindow[]) => all.filter((w) => w.mode !== "minimized").sort((a, b) => a.z - b.z);
/** Windows in the tabs, in the order they were minimized. */
export const minimizedTabs = (all: PreviewWindow[]) => all.filter((w) => w.mode === "minimized").sort((a, b) => a.tab - b.tab);
