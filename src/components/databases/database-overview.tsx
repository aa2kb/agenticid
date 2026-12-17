import { useState } from "react";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { atLeast, databaseApi, errorText, ROLE_LABELS } from "@/lib/databases/api";
import type { Database, Overview } from "@/lib/databases/types";
import { GridDashboard02Icon as GridTableIcon } from "@/components/icons";
import { RefreshIcon } from "@/components/icons";
import { CapacityRing } from "./capacity-ring";
import { Failure, Loading, Problem } from "./states";
import { useLoad } from "./use-load";
import { formatBytes, formatCount, formatWhen, usageSummary } from "./values";

type Props = {
  agent: string;
  database: Database;
  /** Bumped by the screen after a change that alters the counts (a table or row added), so the numbers reload. */
  version: number;
  onOpenTable: (key: string) => void;
  onNewTable: () => void;
  onShare: () => void;
  onRename: () => void;
  onArchive: () => void;
  /** The screen replaces the database with a fresher copy (a new usage reading). */
  onUsage: (usage: Database["usage"]) => void;
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function UsagePanel({ agent, database, onUsage }: Pick<Props, "agent" | "database" | "onUsage">) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const usage = database.usage;
  const known = usage.usedBytes !== null && usage.state !== "unavailable";
  const refresh = async () => {
    setBusy(true);
    setError(null);
    try {
      onUsage(await databaseApi.usage(agent, database.id, true));
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Storage</CardTitle>
        <CardDescription>{usageSummary(usage)}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <CapacityRing usage={usage} size="lg" />
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
            <Stat label="Used" value={known ? formatBytes(usage.usedBytes!) : "Not available"} />
            <Stat label="Available" value={usage.availableBytes !== null && usage.state !== "unavailable" ? formatBytes(usage.availableBytes) : "Not available"} />
            <Stat label="Limit" value={formatBytes(usage.limitBytes)} />
            <Stat label="Measured" value={usage.measuredAt ? formatWhen(usage.measuredAt) : "Never"} />
          </div>
        </div>
        {usage.state === "stale" && <p className="text-sm text-muted-foreground">This is the last measurement; a newer one could not be taken. Refresh to try again.</p>}
        {usage.state === "unavailable" && <p className="text-sm text-muted-foreground">Storage use could not be measured, so no figure is shown. It does not mean the database is empty.</p>}
        <Failure message={error} />
        <div>
          <Button variant="outline" size="sm" disabled={busy} aria-busy={busy} onClick={() => void refresh()}>
            <RefreshIcon className="size-4" />
            {busy ? "Measuring…" : "Refresh usage"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** A database at a glance: totals, each table, storage, and the owner's actions (share, rename, archive). */
export function DatabaseOverview({ agent, database, version, onOpenTable, onNewTable, onShare, onRename, onArchive, onUsage }: Props) {
  const owner = database.role === "owner";
  const [data, reload] = useLoad<Overview>(`${agent}:${database.id}:${version}`, (signal) => databaseApi.overview(agent, database.id, signal));
  const shared = database.scope.type === "team";
  return (
    <div className="grid gap-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl leading-6 font-semibold tracking-tight">{database.name}</h1>
            <Badge variant={shared ? "primary-light" : "secondary"} size="sm">
              {shared ? (database.scope.teamName ?? "Shared") : "Private"}
            </Badge>
            <Badge variant="outline" size="sm">
              {ROLE_LABELS[database.role]}
            </Badge>
          </div>
          {database.description && <p className="text-sm text-muted-foreground">{database.description}</p>}
        </div>
        {owner && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={onShare}>
              Share
            </Button>
            <Button size="sm" variant="outline" onClick={onRename}>
              Rename
            </Button>
            <Button size="sm" variant="outline" onClick={onArchive}>
              Archive database
            </Button>
          </div>
        )}
      </div>

      {data.status === "loading" && <Loading label="Loading the overview" />}
      {data.status === "error" && <Problem title="The overview could not be loaded" message={data.message} retry={reload} />}
      {data.status === "ready" && (
        <>
          <div className="flex gap-8">
            <Stat label="Tables" value={formatCount(data.data.totals.tables)} />
            <Stat label="Rows" value={formatCount(data.data.totals.rows)} />
          </div>
          <Card size="sm">
            <CardHeader>
              <CardTitle>Tables</CardTitle>
              <CardDescription>Open a table to see its rows.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {data.data.tables.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No tables yet.{atLeast(database.role, "owner") ? " Create the first one to start adding rows." : " An owner can create one."}
                </p>
              ) : (
                <ItemGroup>
                  {data.data.tables.map((table) => (
                    <Item key={table.key} size="sm">
                      <ItemMedia variant="icon">
                        <GridTableIcon />
                      </ItemMedia>
                      <ItemContent>
                        <ItemTitle>{table.label}</ItemTitle>
                        <ItemDescription>
                          {formatCount(table.fields)} {table.fields === 1 ? "field" : "fields"} · {formatCount(table.rows)} {table.rows === 1 ? "row" : "rows"}
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <Button variant="outline" size="sm" onClick={() => onOpenTable(table.key)} aria-label={`Open ${table.label}`}>
                          Open
                        </Button>
                      </ItemActions>
                    </Item>
                  ))}
                </ItemGroup>
              )}
              {owner && (
                <div>
                  <Button variant="outline" size="sm" onClick={onNewTable}>
                    New table
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
      <UsagePanel agent={agent} database={database} onUsage={onUsage} />
    </div>
  );
}
