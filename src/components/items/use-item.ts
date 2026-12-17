import { useEffect, useState } from "react";
import type { ScreenHref } from "@/lib/console/links";
import { itemErrorText, itemsApi, type Item } from "@/lib/items/api";

export type ItemState = {
  item: Item | null;
  error: string | null;
  missing: boolean;
};

/** Opens an item by its ref (`agent` is who the page acts as, for Databases and Drive). A missing item and one you may not open look the same. */
export function useItem(ref: string, agent: string | null): ItemState {
  const [state, setState] = useState<ItemState>({
    item: null,
    error: null,
    missing: false,
  });
  useEffect(() => {
    const stop = new AbortController();
    setState({ item: null, error: null, missing: false });
    itemsApi.resolve(ref, agent, stop.signal).then(
      (item) => setState({ item, error: null, missing: false }),
      (failure: unknown) => {
        if (stop.signal.aborted) return;
        const status = (failure as { status?: number }).status;
        setState({
          item: null,
          error: itemErrorText(failure),
          missing: status === 404 || status === 400,
        });
      },
    );
    return () => stop.abort();
  }, [ref, agent]);
  return state;
}

/** A console path of the signed-in app, in the design preview's address space when that is where the page is. */
export const inBase = (path: string, base: string): ScreenHref =>
  (base === "/preview/agentframe-app" && path.startsWith("/app")
    ? `${base}${path.slice(4)}`
    : path) as ScreenHref;
