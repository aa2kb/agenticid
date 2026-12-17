import { useCallback, useEffect, useRef, useState } from "react";
import { databaseApi, errorCode, errorText } from "@/lib/databases/api";
import type { Row, RowQuery } from "@/lib/databases/types";

const PAGE = 50;

type Labels = Record<string, Record<string, string>>;

export type RowsState = {
  rows: Row[];
  /** The count of every matching row, known from the first page on. */
  total: number | null;
  labels: Labels;
  status: "loading" | "ready" | "error";
  error: string | null;
  /** The code of the refusal (schema_changed asks the screen to reload the table). */
  code: string | null;
  loadingMore: boolean;
  hasMore: boolean;
};

const START: RowsState = { rows: [], total: null, labels: {}, status: "loading", error: null, code: null, loadingMore: false, hasMore: false };

const mergeLabels = (a: Labels, b: Labels): Labels => {
  const out: Labels = { ...a };
  for (const [key, entries] of Object.entries(b)) out[key] = { ...out[key], ...entries };
  return out;
};

/**
 * The rows of one table, a page at a time. A new table or query starts over; `reload()` fetches the first page again
 * and keeps showing the old rows until it arrives. `loadMore()` follows the `next` cursor and is safe to call
 * repeatedly (a page already on its way is not asked for twice).
 */
export function useRows(agent: string, databaseId: string, table: string, query: Pick<RowQuery, "q" | "sort" | "filter">) {
  const [state, setState] = useState<RowsState>(START);
  const [tick, setTick] = useState(0);
  const cursor = useRef<string | null>(null);
  const generation = useRef(0);
  const loading = useRef(false);
  const queryKey = JSON.stringify([agent, databaseId, table, query.q ?? "", query.sort ?? "", query.filter ?? []]);
  const lastKey = useRef(queryKey);
  const queryRef = useRef(query);
  useEffect(() => {
    queryRef.current = query;
  });

  useEffect(() => {
    const controller = new AbortController();
    const mine = ++generation.current;
    const fresh = lastKey.current !== queryKey;
    lastKey.current = queryKey;
    loading.current = false;
    if (fresh) {
      cursor.current = null;
      setState(START);
    }
    const q = queryRef.current;
    databaseApi.rows(agent, databaseId, table, { limit: PAGE, q: q.q || undefined, sort: q.sort ?? undefined, filter: q.filter }, controller.signal).then(
      (page) => {
        if (controller.signal.aborted || mine !== generation.current) return;
        cursor.current = page.next;
        setState({ rows: page.rows, total: page.total, labels: page.labels, status: "ready", error: null, code: null, loadingMore: false, hasMore: page.next !== null });
      },
      (caught: unknown) => {
        if (controller.signal.aborted || mine !== generation.current) return;
        setState((s) => ({ ...s, status: "error", error: errorText(caught), code: errorCode(caught), loadingMore: false }));
      },
    );
    return () => controller.abort();
  }, [agent, databaseId, table, queryKey, tick]);

  const loadMore = useCallback(() => {
    if (loading.current || cursor.current === null) return;
    loading.current = true;
    const mine = generation.current;
    const q = queryRef.current;
    setState((s) => ({ ...s, loadingMore: true }));
    databaseApi.rows(agent, databaseId, table, { limit: PAGE, cursor: cursor.current, q: q.q || undefined, sort: q.sort ?? undefined, filter: q.filter }).then(
      (page) => {
        if (mine !== generation.current) return;
        loading.current = false;
        cursor.current = page.next;
        setState((s) => {
          const seen = new Set(s.rows.map((r) => r.id));
          return { ...s, rows: [...s.rows, ...page.rows.filter((r) => !seen.has(r.id))], labels: mergeLabels(s.labels, page.labels), loadingMore: false, hasMore: page.next !== null };
        });
      },
      (caught: unknown) => {
        if (mine !== generation.current) return;
        loading.current = false;
        setState((s) => ({ ...s, loadingMore: false, hasMore: false, status: "error", error: errorText(caught), code: errorCode(caught) }));
      },
    );
  }, [agent, databaseId, table]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  /** A saved row replaces its old copy in place, so the person keeps their place in a long list. */
  const replace = useCallback((row: Row) => setState((s) => ({ ...s, rows: s.rows.map((r) => (r.id === row.id ? row : r)) })), []);
  const remove = useCallback((id: string) => setState((s) => ({ ...s, rows: s.rows.filter((r) => r.id !== id), total: s.total === null ? null : Math.max(0, s.total - 1) })), []);

  return { ...state, loadMore, reload, replace, remove };
}
