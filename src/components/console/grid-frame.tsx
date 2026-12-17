import { useTable, type ColumnDef } from "@tanstack/react-table";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { DataGrid, DataGridContainer, dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import { Frame, FramePanel } from "@/components/reui/frame";

export type Columns<T extends object> = ColumnDef<DataGridFeatures, T>[];

/** Rows per page; the stock grid would otherwise stop at 10 with no way to the rest. */
const PAGE_SIZE = 50;

/**
 * `pinned` is the id of a column that stays in view while the others scroll sideways.
 * `scrollHint` is a short line shown just above the table only while the table is wider than its box; it also describes the scroll area to screen readers.
 */
type Props<T extends object> = { columns: Columns<T>; data: T[]; emptyMessage: string; pinned?: string; scrollHint?: string };

/** True while the grid's scroll area has columns outside its box (a phone), updated as the box or the table resizes. */
function useSideOverflow(box: RefObject<HTMLElement | null>, watch: boolean) {
  const [overflowing, setOverflowing] = useState(false);
  useEffect(() => {
    const root = box.current;
    if (!watch || !root) return;
    const viewport = root.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]");
    if (!viewport) return;
    const measure = () => setOverflowing(viewport.scrollWidth > viewport.clientWidth + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    const table = viewport.querySelector("table");
    if (table) observer.observe(table);
    return () => observer.disconnect();
  }, [box, watch]);
  return overflowing;
}

/** The console's table: a ReUI data grid in a frame, scrolling sideways on narrow screens. */
export function GridFrame<T extends object>({ columns, data, emptyMessage, pinned, scrollHint }: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const overflowing = useSideOverflow(box, !!scrollHint && data.length > 0);
  const table = useTable({
    features: dataGridFeatures,
    data,
    columns,
    initialState: { pagination: { pageIndex: 0, pageSize: PAGE_SIZE }, columnPinning: { start: pinned ? [pinned] : [], end: [] } },
  });
  return (
    <Frame spacing="sm" className="w-full min-w-0">
      <FramePanel>
        {scrollHint && overflowing && (
          <p id={hintId} className="px-1 pb-2 text-xs text-muted-foreground">
            {scrollHint}
          </p>
        )}
        <DataGrid table={table} recordCount={data.length} emptyMessage={emptyMessage} tableLayout={{ columnsPinnable: !!pinned }}>
          <div ref={box}>
            <DataGridContainer>
              {/* Keyboard focus scrolls a cell clear of the pinned column, not under it (wider than any pinned column). */}
              <DataGridScrollArea
                orientation="horizontal"
                role={scrollHint && overflowing ? "group" : undefined}
                aria-label={scrollHint && overflowing ? "Scrollable table" : undefined}
                aria-describedby={scrollHint && overflowing ? hintId : undefined}
                className={pinned ? "[&_[data-slot=scroll-area-viewport]]:scroll-ps-48" : undefined}
              >
                <DataGridTable />
              </DataGridScrollArea>
            </DataGridContainer>
          </div>
          {data.length > PAGE_SIZE && <DataGridPagination />}
        </DataGrid>
      </FramePanel>
    </Frame>
  );
}
