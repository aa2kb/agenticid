/** The selected view (grid, list, column) is kept while browsing: in memory for the session and in localStorage for the next visit. */
import { useSyncExternalStore } from "react";
import type { ViewMode } from "./types";

const KEY = "agenticid.drive.view";
const MODES: readonly ViewMode[] = ["grid", "list", "column"];
export const isViewMode = (value: unknown): value is ViewMode => MODES.includes(value as ViewMode);

let chosen: ViewMode | undefined;
const listeners = new Set<() => void>();

function stored(): ViewMode | undefined {
  try {
    const value = globalThis.localStorage?.getItem(KEY);
    return isViewMode(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export const readView = (): ViewMode => chosen ?? stored() ?? "grid";

export function chooseView(mode: ViewMode) {
  chosen = mode;
  try {
    globalThis.localStorage?.setItem(KEY, mode);
  } catch {
    // Private mode: the choice still holds for this session.
  }
  listeners.forEach((listen) => listen());
}

/** Test hook: forget the session's choice. */
export function resetView() {
  chosen = undefined;
}

const subscribe = (listen: () => void) => {
  listeners.add(listen);
  return () => void listeners.delete(listen);
};

export function useView() {
  return [useSyncExternalStore(subscribe, readView, () => "grid" as ViewMode), chooseView] as const;
}
