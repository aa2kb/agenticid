import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { DatabaseIcon } from "@/components/icons";
import { ConsoleShell } from "@/components/console/console-shell";
import { EmptyState } from "@/components/console/empty-state";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Console } from "@/lib/console/types";
import { databaseApi, errorText } from "@/lib/databases/api";
import type { ApiField, Database, FieldInput, Place, Table } from "@/lib/databases/types";
import { SidebarMenuIcon as LayoutSidebarRightIcon } from "@/components/icons";
import { ArchiveDialog, NewDatabaseDialog, NewTableDialog, RenameDatabaseDialog } from "./database-dialogs";
import { DatabaseOverview } from "./database-overview";
import { DatabaseShareDialog } from "./database-share-dialog";
import { DatabaseSidebar } from "./database-sidebar";
import { useDirectory } from "./directory";
import { Loading, Problem } from "./states";
import { TableGrid } from "./table-grid";
import { useLoad } from "./use-load";

type Props = { console: Console; agent: string | null; database: string | null; table: string | null; row: string | null };
type Dialog = "database" | "table" | "rename" | "archive" | "share" | null;

/** The address keeps the agent and where the person is, so a reload or a shared link lands on the same place. */
function syncAddress(agent: string, place: Place) {
  const params = new URLSearchParams({ agent });
  if (place.database) params.set("database", place.database);
  if (place.database && place.table) params.set("table", place.table);
  if (place.database && place.table && place.row) params.set("row", place.row);
  window.history.replaceState(window.history.state, "", `${window.location.pathname}?${params}`);
}

type Crumb = { label: string; onSelect?: () => void };

function Crumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <Breadcrumb className="min-w-0 flex-1">
      <BreadcrumbList className="flex-nowrap overflow-hidden">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <Fragment key={`${index}:${crumb.label}`}>
              <BreadcrumbItem className="min-w-0">
                {last || !crumb.onSelect ? (
                  <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
                ) : (
                  <Button variant="link" size="xs" className="max-w-40 truncate px-0 text-muted-foreground" onClick={crumb.onSelect}>
                    {crumb.label}
                  </Button>
                )}
              </BreadcrumbItem>
              {!last && <BreadcrumbSeparator />}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

function Workspace({ initialAgent, initial, base }: { initialAgent: string; initial: Place; base: Console["basePath"] }) {
  const { isMobile } = useSidebar();
  const agent = initialAgent;
  const [place, setPlace] = useState<Place>(initial);
  const [version, setVersion] = useState(0);
  const [listOpen, setListOpen] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);

  const [databases, reloadDatabases] = useLoad(agent, (signal) => databaseApi.list(agent, signal));
  const all = databases.status === "ready" ? databases.data : null;
  const database: Database | null = all ? (all.find((d) => d.id === place.database) ?? (place.database === null ? (all[0] ?? null) : null)) : null;
  const ready = database?.storage === "ready";

  const [loadedTables, reloadTables, setTables] = useLoad<Table[]>(database && ready ? `${agent}:${database.id}` : null, (signal) =>
    databaseApi.tables(agent, database!.id, signal).then((list) => list.filter((t) => !t.archived)),
  );
  const tables = loadedTables.status === "ready" ? loadedTables.data : null;
  const table = tables && place.table ? (tables.find((t) => t.key === place.table) ?? null) : null;
  const directory = useDirectory(agent, database);

  const effective: Place = { database: database?.id ?? null, table: place.table, row: place.row };
  const go = useCallback(
    (next: Place) => {
      setPlace(next);
      setSheetOpen(false);
      syncAddress(agent, next);
    },
    [agent],
  );
  const bump = useCallback(() => setVersion((n) => n + 1), []);

  const openDatabase = (id: string, key: string | null) => go({ database: id, table: key, row: null });

  /** Sets the storage up again (safe to repeat), then reads the databases once more. A viewer is told why not. */
  const retryStorage = async (quiet = false) => {
    if (!database) return;
    try {
      await databaseApi.provision(agent, database.id);
    } catch (error) {
      if (!quiet) toast.error(errorText(error));
    }
    reloadDatabases();
    bump();
  };

  // A database whose storage has never been set up is set up once when it is first opened.
  const autoTried = useRef(new Set<string>());
  const provisionKey = database && database.storage === "provisioning" ? `${agent}:${database.id}` : null;
  useEffect(() => {
    if (!provisionKey || autoTried.current.has(provisionKey)) return;
    autoTried.current.add(provisionKey);
    void retryStorage(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provisionKey]);

  const createDatabase = async (body: { name: string; description?: string; teamId?: string }) => {
    const made = await databaseApi.create(agent, body);
    reloadDatabases();
    bump();
    openDatabase(made.id, null);
    toast.success(`Created ${made.name}`);
  };
  const renameDatabase = async (body: { name: string; description: string }) => {
    if (!database) return;
    await databaseApi.update(agent, database.id, body);
    reloadDatabases();
    toast.success("Database saved");
  };
  const archiveDatabase = async () => {
    if (!database) return;
    await databaseApi.archive(agent, database.id);
    toast.success(`Archived ${database.name}`);
    reloadDatabases();
    bump();
    go({ database: null, table: null, row: null });
  };
  const createTable = async (body: { key: string; label?: string; fields?: FieldInput[] }) => {
    if (!database) return;
    const made = await databaseApi.createTable(agent, database.id, body);
    // The new table goes into the list before the person lands on it, so it is never "missing" while the list reloads.
    setTables((list) => [...(list ?? []).filter((t) => t.key !== made.key), made].sort((a, b) => a.position - b.position));
    reloadTables();
    bump();
    toast.success(`Created ${made.label}`);
    go({ database: database.id, table: made.key, row: null });
  };
  const renameTable = async (label: string) => {
    if (!database || !table) return;
    // The table's own `updatedAt` goes back with the change, so a change someone else made first is refused, not overwritten.
    const saved = await databaseApi.updateTable(agent, database.id, table.key, { label, updatedAt: table.updatedAt });
    // The response carries the new `updatedAt`: a second change in a row must not conflict with the first.
    setTables((list) => (list ?? []).map((t) => (t.key === table.key ? { ...t, ...saved } : t)));
    reloadTables();
    bump();
    toast.success(`Renamed to ${saved.label}`);
  };
  const archiveTable = async () => {
    if (!database || !table) return;
    await databaseApi.archiveTable(agent, database.id, table.key);
    setTables((list) => (list ?? []).filter((t) => t.key !== table.key));
    reloadTables();
    bump();
    toast.success(`Archived ${table.label}`);
    // Back to the database's overview, which lists the tables that are left.
    go({ database: database.id, table: null, row: null });
  };
  /** After a conflict: read the tables again and hold them at once, so the next try sends the current `updatedAt`. */
  const loadLatestTables = useCallback(async () => {
    if (!database) return;
    const list = (await databaseApi.tables(agent, database.id)).filter((t) => !t.archived);
    setTables(() => list);
  }, [agent, database, setTables]);
  /** A field was saved: hold the response's field (with its new `updatedAt`) in place of the old one. */
  const fieldSaved = useCallback(
    (field: ApiField) => setTables((list) => (list ?? []).map((t) => (t.key === table?.key ? { ...t, fields: t.fields.map((f) => (f.id === field.id ? field : f)) } : t))),
    [setTables, table?.key],
  );
  const tableChanged = useCallback(() => {
    reloadTables();
    bump();
  }, [reloadTables, bump]);

  const closeDialog = (open: boolean) => !open && setDialog(null);

  const sidebar = (
    <DatabaseSidebar
      agent={agent}
      databases={databases}
      place={effective}
      version={version}
      onOpen={openDatabase}
      onNewDatabase={() => setDialog("database")}
      onNewTable={(target) => {
        openDatabase(target.id, null);
        setDialog("table");
      }}
      className="h-full w-64 shrink-0"
    />
  );

  const crumbs: Crumb[] = [{ label: "Databases", onSelect: database ? () => go({ database: null, table: null, row: null }) : undefined }];
  if (database) {
    crumbs.push({ label: database.name, onSelect: table ? () => go({ database: database.id, table: null, row: null }) : undefined });
    if (table) crumbs.push({ label: table.label });
  }

  const body = () => {
    if (databases.status === "loading") return <Loading label="Loading your databases" />;
    if (databases.status === "error") return <Problem title="Couldn't load your databases" message={databases.message} retry={reloadDatabases} />;
    if (!all || all.length === 0)
      return (
        <div className="grid gap-3">
          <EmptyState Icon={DatabaseIcon} title="No databases yet" />
          <div className="flex justify-center">
            <Button onClick={() => setDialog("database")}>New database</Button>
          </div>
        </div>
      );
    if (!database)
      return <Problem title="This database isn't available" message="It may be archived, or not shared with you." retry={() => go({ database: null, table: null, row: null })} label="Show databases" />;
    if (database.storage === "failed")
      return <Problem title="This database's storage failed to set up" message="Your data is safe. Try setting it up again." retry={() => void retryStorage()} label="Retry" />;
    if (database.storage === "provisioning")
      return <Problem title="Setting up this database's storage" message="This usually takes a few seconds. If it stays like this, check again to set it up once more." retry={() => void retryStorage()} label="Check again" />;
    if (loadedTables.status === "loading") return <Loading label="Loading the tables" />;
    if (loadedTables.status === "error") {
      const unavailable = /isn't available|can't be reached/.test(loadedTables.message);
      return <Problem title={unavailable ? "Databases aren't reachable right now" : "Couldn't load the tables"} message={loadedTables.message} retry={reloadTables} />;
    }
    // Only a list that is up to date and still lacks the table means it is gone; while it reloads, the table is loading.
    if (place.table && !table && loadedTables.refreshing) return <Loading label="Loading the table" />;
    if (place.table && !table)
      return <Problem title="This table isn't available" message="It may have been archived or renamed." retry={() => go({ database: database.id, table: null, row: null })} label="Open the database" />;
    if (table && tables) {
      return (
        <TableGrid
          key={`${database.id}:${table.key}`}
          agent={agent}
          base={base}
          database={database}
          table={table}
          tables={tables}
          directory={directory}
          openRow={place.row}
          onOpenRow={(row) => go({ database: database.id, table: table.key, row })}
          onTableChanged={tableChanged}
          onDataChanged={bump}
          onRenameTable={renameTable}
          onLoadLatest={loadLatestTables}
          onFieldSaved={fieldSaved}
          onArchiveTable={archiveTable}
        />
      );
    }
    return (
      <div className="min-h-0 flex-1 overflow-auto">
        <DatabaseOverview
          agent={agent}
          database={database}
          version={version}
          onOpenTable={(key) => go({ database: database.id, table: key, row: null })}
          onNewTable={() => setDialog("table")}
          onShare={() => setDialog("share")}
          onRename={() => setDialog("rename")}
          onArchive={() => setDialog("archive")}
          onUsage={reloadDatabases}
        />
      </div>
    );
  };

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1">
      {!isMobile && listOpen && sidebar}
      {isMobile && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Databases navigation</SheetTitle>
              <SheetDescription>Choose a database or a table</SheetDescription>
            </SheetHeader>
            {sidebar}
          </SheetContent>
        </Sheet>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 px-3 py-2">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Toggle the database list"
                  aria-pressed={isMobile ? sheetOpen : listOpen}
                  onClick={() => (isMobile ? setSheetOpen(true) : setListOpen((open) => !open))}
                />
              }
            >
              <LayoutSidebarRightIcon className="size-4 -scale-x-100" />
            </TooltipTrigger>
            <TooltipContent>Show or hide the database list</TooltipContent>
          </Tooltip>
          <Crumbs crumbs={crumbs} />
        </div>
        {body()}
      </div>
      <NewDatabaseDialog open={dialog === "database"} onOpenChange={closeDialog} onCreate={createDatabase} />
      {database && ready && <NewTableDialog open={dialog === "table"} onOpenChange={closeDialog} onCreate={createTable} />}
      {database && <RenameDatabaseDialog database={database} open={dialog === "rename"} onOpenChange={closeDialog} onSave={renameDatabase} />}
      {database && (
        <ArchiveDialog
          open={dialog === "archive"}
          onOpenChange={closeDialog}
          title={`Archive ${database.name}?`}
          description="It leaves the list and nobody can open it. Its data is kept, and its storage still counts until it is removed."
          confirm="Archive database"
          onConfirm={archiveDatabase}
        />
      )}
      {database && ready && <DatabaseShareDialog agent={agent} database={database} open={dialog === "share"} onOpenChange={closeDialog} onChanged={reloadDatabases} />}
    </div>
  );
}

/** Databases: every database the signed-in person can open in the active team, with its tables, in the console's shell at full width. */
export function DatabasesScreen({ console, agent, database, table, row }: Props) {
  const initial = useMemo<Place>(() => ({ database, table: database ? table : null, row: database && table ? row : null }), [database, table, row]);
  return (
    <ConsoleShell console={console} section="Databases" fill>
      {agent ? (
        <Workspace key={console.orgId ?? "none"} initialAgent={agent} initial={initial} base={console.basePath} />
      ) : (
        <EmptyState Icon={DatabaseIcon} title="Add an agent to use Databases" />
      )}
    </ConsoleShell>
  );
}
