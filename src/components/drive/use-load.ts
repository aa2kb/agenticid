import { useEffect, useRef, useState } from "react";
import { errorText } from "@/lib/drive/api";

export type Load<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T };

/**
 * Loads something for `key` (null: nothing to load yet). A new key starts from "loading"; `reload()` fetches again
 * and keeps showing the old data meanwhile, so the screen does not flash after an upload.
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
    lastKey.current = key;
    loader.current(controller.signal).then(
      (data) => !controller.signal.aborted && setState({ status: "ready", data }),
      (error: unknown) => !controller.signal.aborted && setState({ status: "error", message: errorText(error) }),
    );
    return () => controller.abort();
  }, [key, tick]);

  return [state, () => setTick((n) => n + 1)] as const;
}
