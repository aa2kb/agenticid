import { type ColumnDef, useTable } from "@tanstack/react-table";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  DataGrid,
  DataGridContainer,
  type DataGridFeatures,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid";
import { DataGridTableVirtual } from "@/components/reui/data-grid/data-grid-table-virtual";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { atLeast, databaseApi, ROLE_LABELS } from "@/lib/databases/api";
import type { FieldDef } from "@/lib/databases/fields";
import type {
  ApiField,
  Database,
  FieldInput,
  FieldPatch,
  Row,
  Table,
} from "@/lib/databases/types";
import {
  type ColumnView,
  DEFAULT_WIDTH,
  type Filter,
  filterParams,
  MAX_WIDTH,
  MIN_WIDTH,
  moveKey,
  moveTo,
  orderKeys,
  readView,
  resetView,
  type Sort,
  sortParam,
  writeView,
} from "@/lib/databases/view";
import { ThreeDotsMenuHorizontalIcon as DotsHorizontalIcon } from "@/components/icons";
import { PlusIcon } from "@/components/icons";
import { Cell } from "./cells";
import { ArchiveDialog, RenameTableDialog } from "./database-dialogs";
import type { Directory } from "./directory";
import {
  AddFieldDialog,
  ChangeTypeDialog,
  EditFieldDialog,
} from "./field-dialogs";
import { DragStateContext, FieldHeader, type HeaderActions } from "./field-header";
import { FilterBar } from "./filter-bar";
import { AddRowDialog, RowSheet } from "./row-forms";
import { Problem } from "./states";
import { useDebounced } from "./use-debounced";
import { useRows } from "./use-rows";
import type { InputContext } from "./value-input";
import { activeFields, columnLabel, rowsLabel } from "./values";

const INDEX = "__index";
const ADD = "__add_field";

type Props = {
  agent: string;
  /** The console the screen is in (for the record's full page). */
  base?: "/app" | "/demo" | "/preview/agentframe-app";
  database: Database;
  table: Table;
  tables: Table[];
  directory: Directory;
  /** The row open in the side sheet (from the address), or null. */
  openRow: string | null;
  onOpenRow: (id: string | null) => void;
  /** The table's fields changed: fetch the table again. */
  onTableChanged: () => void;
  /** Rows were added or removed: the overview and the usage are out of date. */
  onDataChanged: () => void;
  /** Owner only: change the table's label, or archive the table (the screen reloads the list and moves the selection). */
  onRenameTable: (label: string) => Promise<void>;
  onArchiveTable: () => Promise<void>;
  /** After a version conflict on a schema edit: read the table definitions again (the dialog keeps what was typed). */
  onLoadLatest: () => Promise<void>;
  /** A field was saved: the screen holds the response's field, with its new `updatedAt`. */
  onFieldSaved: (field: ApiField) => void;
};

type Dialog =
  | { kind: "add-row" }
  | { kind: "add-field" }
  | { kind: "edit"; field: FieldDef }
  | { kind: "type"; field: FieldDef }
  | { kind: "archive"; field: FieldDef }
  | { kind: "rename-table" }
  | { kind: "archive-table" }
  | null;

/**
 * One table's rows on the stock ReUI data grid (TanStack Table with the row-virtualised body): sorting, filtering and
 * search are the server's, rows arrive a page at a time as the person scrolls, and the column order and widths are the
 * person's own, kept in this browser.
 */
export function TableGrid({
  agent,
  base,
  database,
  table,
  tables,
  directory,
  openRow,
  onOpenRow,
  onTableChanged,
  onDataChanged,
  onRenameTable,
  onArchiveTable,
  onLoadLatest,
  onFieldSaved,
}: Props) {
  const canEditRows = atLeast(database.role, "editor");
  const canEditSchema = database.role === "owner";
  const fields = useMemo(() => activeFields(table.fields), [table.fields]);

  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 300);
  const [sort, setSort] = useState<Sort>(null);
  const [filters, setFilters] = useState<Filter[]>([]);
  const [view, setView] = useState<ColumnView>(() =>
    readView(database.id, table.key),
  );
  const [sizing, setSizing] = useState<Record<string, number>>(
    () => view.widths,
  );
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  const rows = useRows(agent, database.id, table.key, {
    q,
    sort: sortParam(sort),
    filter: filterParams(filters),
  });
  const { replace, remove, reload, loadMore } = rows;

  const order = useMemo(
    () =>
      orderKeys(
        fields.map((f) => f.key),
        view.order,
      ),
    [fields, view.order],
  );
  const byKey = useMemo(() => new Map(fields.map((f) => [f.key, f])), [fields]);

  // The layout is remembered per table, in this browser only.
  const savedWidths = useDebounced(sizing, 300);
  useEffect(() => {
    const widths: Record<string, number> = {};
    for (const [key, width] of Object.entries(savedWidths))
      if (byKey.has(key)) widths[key] = width;
    writeView(database.id, table.key, { order: view.order, widths });
  }, [savedWidths, view.order, byKey, database.id, table.key]);

  const setOrder = useCallback(
    (next: string[]) => setView((v) => ({ ...v, order: next })),
    [],
  );

  // The handlers read the latest order and dragged column from refs, so `actions` (and with it the column definitions)
  // stays the same while a drag runs: replacing the headers mid-drag makes the browser drop the drag.
  const orderRef = useRef(order);
  orderRef.current = order;
  const draggingRef = useRef<string | null>(null);
  const dragState = useMemo(() => ({ dragging, over }), [dragging, over]);

  const actions: HeaderActions = useMemo(
    () => ({
      sort,
      canEditSchema,
      onSort: (key, direction) =>
        setSort(
          direction === "none" ? null : { key, desc: direction === "desc" },
        ),
      onMove: (key, by) => setOrder(moveKey(orderRef.current, key, by)),
      onDragStart: (key) => {
        draggingRef.current = key;
        setDragging(key);
      },
      onDragOver: setOver,
      onDrop: (target) => {
        const source = draggingRef.current;
        if (source) setOrder(moveTo(orderRef.current, source, target));
        draggingRef.current = null;
        setDragging(null);
        setOver(null);
      },
      onDragEnd: () => {
        draggingRef.current = null;
        setDragging(null);
        setOver(null);
      },
      onEdit: (field) => setDialog({ kind: "edit", field }),
      onChangeType: (field) => setDialog({ kind: "type", field }),
      onArchive: (field) => setDialog({ kind: "archive", field }),
    }),
    [sort, canEditSchema, setOrder],
  );

  const columns = useMemo<ColumnDef<DataGridFeatures, Row>[]>(() => {
    const context = { labels: rows.labels, directory };
    const index: ColumnDef<DataGridFeatures, Row> = {
      id: INDEX,
      header: () => <span className="text-muted-foreground">#</span>,
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="xs"
          className="tabular-nums text-muted-foreground"
          aria-label={`Open record ${row.index + 1}`}
          onClick={(event) => {
            event.stopPropagation();
            onOpenRow(row.original.id);
          }}
        >
          {row.index + 1}
        </Button>
      ),
      size: 64,
      minSize: 64,
      maxSize: 64,
      enableResizing: false,
      enableSorting: false,
      meta: { headerTitle: "Row number" },
    };
    const data = order.flatMap((key): ColumnDef<DataGridFeatures, Row>[] => {
      const field = byKey.get(key);
      if (!field) return [];
      return [
        {
          id: field.key,
          accessorFn: (row) => row.data[field.key] ?? null,
          header: () => <FieldHeader field={field} actions={actions} />,
          cell: ({ row }) => (
            <Cell field={field} row={row.original} context={context} />
          ),
          size: DEFAULT_WIDTH,
          minSize: MIN_WIDTH,
          maxSize: MAX_WIDTH,
          enableSorting: false,
          meta: { headerTitle: columnLabel(field) },
        },
      ];
    });
    const add: ColumnDef<DataGridFeatures, Row>[] = canEditSchema
      ? [
          {
            id: ADD,
            header: () => (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Add field"
                      onClick={() => setDialog({ kind: "add-field" })}
                    />
                  }
                >
                  <PlusIcon className="size-4" />
                </TooltipTrigger>
                <TooltipContent>Add field</TooltipContent>
              </Tooltip>
            ),
            cell: () => null,
            size: 52,
            minSize: 52,
            maxSize: 52,
            enableResizing: false,
            enableSorting: false,
            meta: { headerTitle: "Add field" },
          },
        ]
      : [];
    return [index, ...data, ...add];
  }, [order, byKey, actions, rows.labels, directory, canEditSchema, onOpenRow]);

  const columnOrder = useMemo(
    () => [INDEX, ...order, ...(canEditSchema ? [ADD] : [])],
    [order, canEditSchema],
  );
  const pagination = useMemo(
    () => ({ pageIndex: 0, pageSize: Math.max(rows.rows.length, 1) }),
    [rows.rows.length],
  );
  const sorting = useMemo(
    () => (sort ? [{ id: sort.key, desc: sort.desc }] : []),
    [sort],
  );

  const grid = useTable({
    features: dataGridFeatures,
    data: rows.rows,
    columns,
    getRowId: (row) => row.id,
    manualSorting: true,
    state: {
      sorting,
      pagination,
      columnOrder,
      columnSizing: sizing,
      columnPinning: { start: [INDEX], end: canEditSchema ? [ADD] : [] },
    },
    onColumnSizingChange: (updater) =>
      setSizing((current) =>
        typeof updater === "function" ? updater(current) : updater,
      ),
  });

  const context: InputContext = useMemo(
    () => ({
      agent,
      databaseId: database.id,
      tables,
      directory,
      labels: rows.labels,
    }),
    [agent, database.id, tables, directory, rows.labels],
  );
  const customised = view.order.length > 0 || Object.keys(sizing).length > 0;
  const refine = q !== "" || filters.length > 0;

  const resetColumns = () => {
    resetView(database.id, table.key);
    setView({ order: [], widths: {} });
    setSizing({});
    toast.success("Columns reset to the default order and widths");
  };

  const addRow = async (data: Record<string, unknown>) => {
    await databaseApi.addRow(agent, database.id, table.key, data);
    toast.success("Row added");
    reload();
    onDataChanged();
  };
  const addField = async (input: FieldInput) => {
    await databaseApi.addField(agent, database.id, table.key, input);
    toast.success("Field added");
    onTableChanged();
  };
  /** The field as the table holds it now (a dialog may have been opened on an older copy, before "Load the latest"). */
  const current = (field: FieldDef) => table.fields.find((f) => f.id === field.id);
  const updateField = async (field: FieldDef, patch: FieldPatch) => {
    const latest = current(field);
    // The field's `updatedAt` as the person is looking at it goes back with the change; a newer edit by someone else is refused.
    const saved = await databaseApi.updateField(
      agent,
      database.id,
      table.key,
      (latest ?? field).key,
      { ...patch, updatedAt: (latest ?? field).updatedAt },
    );
    onFieldSaved(saved.field);
    toast.success("Field saved");
    onTableChanged();
    reload();
  };
  const previewField = (field: FieldDef, patch: FieldPatch) =>
    databaseApi.updateField(agent, database.id, table.key, (current(field) ?? field).key, {
      ...patch,
      preview: true,
    });
  const archiveField = async (field: FieldDef) => {
    await databaseApi.archiveField(agent, database.id, table.key, field.key);
    toast.success("Field archived");
    if (sort?.key === field.key) setSort(null);
    setFilters((list) => list.filter((f) => f.key !== field.key));
    onTableChanged();
  };

  const closeDialog = (open: boolean) => !open && setDialog(null);
  const tableRefs = tables
    .filter((t) => !t.archived)
    .map((t) => ({ key: t.key, label: t.label }));

  const body = () => {
    if (rows.status === "error" && rows.code === "schema_changed") {
      return (
        <Problem
          title="This table's fields changed"
          message="Another person changed the fields. Reload the table to see them."
          retry={onTableChanged}
          label="Reload table"
        />
      );
    }
    if (rows.status === "error" && rows.rows.length === 0)
      return (
        <Problem
          title="The rows could not be loaded"
          message={rows.error ?? undefined}
          retry={reload}
        />
      );
    if (rows.status === "loading" && rows.rows.length === 0) {
      return (
        <div
          className="grid gap-2 p-3"
          aria-busy="true"
          aria-label="Loading rows"
        >
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      );
    }
    return (
      <DragStateContext.Provider value={dragState}>
        <DataGrid
          table={grid}
          recordCount={rows.total ?? rows.rows.length}
          isLoading={false}
          emptyMessage={
            refine
              ? "No rows match these filters."
              : canEditRows
                ? "No rows yet. Use Add row to create the first one."
                : "No rows yet."
          }
          onRowClick={(row: Row) => onOpenRow(row.id)}
          tableLayout={{
            dense: true,
            cellBorder: false,
            rowBorder: true,
            headerSticky: true,
            width: "fixed",
            columnsResizable: true,
            columnsResizeMode: "onChange",
            columnsPinnable: true,
          }}
        >
          <DataGridContainer className="min-h-0 flex-1">
            {/* Filling its container by position gives the scrolling body a definite height in every browser. */}
            <div className="absolute inset-0">
              <DataGridTableVirtual
                height="100%"
                estimateSize={44}
                overscan={8}
                onFetchMore={loadMore}
                isFetchingMore={rows.loadingMore}
                hasMore={rows.hasMore}
                fetchMoreOffset={400}
              />
            </div>
          </DataGridContainer>
        </DataGrid>
      </DragStateContext.Provider>
    );
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {/* Phones: row 1 = row count + the table's actions (Add row, menu); row 2 = Filters, Reset columns and search. From sm up it is one row. */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 sm:px-4">
        <p className="order-1 min-w-0 flex-1 text-sm text-muted-foreground sm:flex-none" aria-live="polite" role="status">
          {rows.status === "loading" && rows.rows.length === 0
            ? "Loading rows"
            : rowsLabel(rows.rows.length, rows.total)}
        </p>
        <div className="order-2 flex items-center gap-2 sm:order-5">
          <Badge variant="outline">{ROLE_LABELS[database.role]}</Badge>
          {canEditRows && (
            <Button size="sm" onClick={() => setDialog({ kind: "add-row" })}>
              <PlusIcon className="size-4" />
              Add row
            </Button>
          )}
          {canEditSchema && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`${table.label} table menu`} />}>
                <DotsHorizontalIcon className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setDialog({ kind: "rename-table" })}>Rename table</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setDialog({ kind: "archive-table" })}>
                  Archive table
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        <div className="order-3 sm:order-2">
          <FilterBar
            fields={fields}
            filters={filters}
            onChange={setFilters}
            directory={directory}
          />
        </div>
        {customised && (
          <Button className="order-3 sm:order-3" variant="ghost" size="sm" onClick={resetColumns}>
            Reset columns
          </Button>
        )}
        <Input
          type="search"
          aria-label="Search rows"
          placeholder="Search rows"
          maxLength={100}
          className="order-4 min-w-32 flex-1 sm:ml-auto sm:w-56 sm:flex-none"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          autoComplete="off"
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-3 pb-3 sm:px-4">
        {body()}
      </div>

      <AddRowDialog
        open={dialog?.kind === "add-row"}
        onOpenChange={closeDialog}
        fields={fields}
        context={context}
        onAdd={addRow}
      />
      {canEditSchema && (
        <AddFieldDialog
          open={dialog?.kind === "add-field"}
          onOpenChange={closeDialog}
          tables={tableRefs}
          onAdd={addField}
        />
      )}
      {dialog?.kind === "edit" && (
        <EditFieldDialog
          open
          onOpenChange={closeDialog}
          field={dialog.field}
          tables={tableRefs}
          context={context}
          onSave={(patch) => updateField(dialog.field, patch)}
          onLoadLatest={onLoadLatest}
        />
      )}
      {dialog?.kind === "type" && (
        <ChangeTypeDialog
          open
          onOpenChange={closeDialog}
          field={dialog.field}
          tables={tableRefs}
          onPreview={(patch) => previewField(dialog.field, patch)}
          onApply={(patch) => updateField(dialog.field, patch)}
          onLoadLatest={onLoadLatest}
        />
      )}
      {dialog?.kind === "archive" && (
        <ArchiveDialog
          open
          onOpenChange={closeDialog}
          title={`Archive the field "${columnLabel(dialog.field)}"?`}
          description="The column disappears from the table. Its values are kept and its name stays reserved."
          confirm="Archive field"
          onConfirm={() => archiveField(dialog.field)}
        />
      )}
      {canEditSchema && dialog?.kind === "rename-table" && <RenameTableDialog open onOpenChange={closeDialog} table={table} onSave={onRenameTable} onLoadLatest={onLoadLatest} />}
      {canEditSchema && dialog?.kind === "archive-table" && (
        <ArchiveDialog
          open
          onOpenChange={closeDialog}
          title={`Archive the table "${table.label}"?`}
          description="It disappears from the sidebar and the overview, and its rows are hidden from everyone. The data is kept."
          confirm="Archive table"
          onConfirm={onArchiveTable}
        />
      )}
      <RowSheet
        base={base}
        rowId={openRow}
        onClose={() => onOpenRow(null)}
        onSaved={replace}
        agent={agent}
        database={database}
        table={table}
        context={context}
        directory={directory}
        onArchived={() => {
          if (openRow) remove(openRow);
          onOpenRow(null);
          onDataChanged();
        }}
        onSchemaStale={onTableChanged}
      />
    </div>
  );
}
