import { useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "@/lib/databases/api";

/** `refreshing` is true while a reload is in flight: the data shown may be older than the server's. */
export type Load<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T; refreshing?: boolean };

/**
 * Loads something for `key` (null: nothing to load yet). A new key starts from "loading"; `reload()` fetches again
 * and keeps showing the old data meanwhile (marked `refreshing`), so the screen does not flash after a change.
 * `set(data)` replaces the data at once, for a change whose result the caller already knows (a created table).
 */
export function useLoad<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  const [tick, setTick] = useState(0);
  const loader = useRef(load);
  const lastKey = useRef<string | null>(null);
  useEffect(() => {
    loader.current = load;
  });

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    if (lastKey.current !== key) setState({ status: "loading" });
    else setState((prev) => (prev.status === "ready" ? { ...prev, refreshing: true } : prev));
    lastKey.current = key;
    loader.current(controller.signal).then(
      (data) => !controller.signal.aborted && setState({ status: "ready", data }),
      (error: unknown) => !controller.signal.aborted && setState({ status: "error", message: errorText(error) }),
    );
    return () => controller.abort();
  }, [key, tick]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  const set = useCallback((update: (current: T | null) => T) => setState((prev) => ({ status: "ready", data: update(prev.status === "ready" ? prev.data : null), refreshing: prev.status === "ready" ? prev.refreshing : true })), []);
  return [state, reload, set] as const;
}
