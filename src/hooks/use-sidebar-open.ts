import { useShared } from "@void/react";
import { useSyncExternalStore } from "react";

/**
 * Whether the desktop sidebar is open. Each screen mounts its own frame, so the choice is kept here between screens;
 * the stock sidebar writes its `sidebar_state` cookie, which the server reads for a full page load (no jump).
 */
let chosen: boolean | undefined;
const listeners = new Set<() => void>();

function subscribe(listen: () => void) {
  listeners.add(listen);
  return () => void listeners.delete(listen);
}

const read = () => chosen ?? !document.cookie.includes("sidebar_state=false");

function choose(open: boolean) {
  chosen = open;
  listeners.forEach((listen) => listen());
}

export function useSidebarOpen() {
  const fromServer = (useShared() as { sidebarOpen?: boolean } | undefined)?.sidebarOpen ?? true;
  return [useSyncExternalStore(subscribe, read, () => fromServer), choose] as const;
}
