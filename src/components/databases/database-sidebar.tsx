import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { DatabaseIcon, GridDashboard02Icon as GridTableIcon } from "@/components/icons";
import { databaseApi } from "@/lib/databases/api";
import type { Database, Place } from "@/lib/databases/types";
import { PlusIcon } from "@/components/icons";
import { CapacityAction } from "./capacity-ring";
import { type Load, useLoad } from "./use-load";

type BranchProps = {
  agent: string;
  database: Database;
  place: Place;
  /** Bumped when tables are created or changed, so open branches read again. */
  version: number;
  onOpen: (databaseId: string, table: string | null) => void;
  onNewTable: (database: Database) => void;
};

/** One database: its name (opens the overview), its storage ring at the far right, and its tables one level below. */
function Branch({ agent, database, place, version, onOpen, onNewTable }: BranchProps) {
  const current = place.database === database.id;
  const ready = database.storage === "ready";
  const [tables] = useLoad(ready ? `${agent}:${database.id}:${version}` : null, (signal) => databaseApi.tables(agent, database.id, signal));
  return (
    <SidebarMenuItem>
      <SidebarMenuButton isActive={current && place.table === null} onClick={() => onOpen(database.id, null)} aria-current={current && place.table === null ? "page" : undefined}>
        <DatabaseIcon />
        <span>{database.name}</span>
      </SidebarMenuButton>
      <CapacityAction name={database.name} usage={database.usage} />
      <SidebarMenuSub>
        {!ready && (
          <SidebarMenuItem>
            <span className="px-2 text-xs text-muted-foreground">{database.storage === "failed" ? "Storage failed to set up" : "Storage is being set up"}</span>
          </SidebarMenuItem>
        )}
        {ready && tables.status === "loading" && (
          <SidebarMenuItem>
            <Skeleton className="h-6 w-full" />
          </SidebarMenuItem>
        )}
        {ready && tables.status === "error" && (
          <SidebarMenuItem>
            <span className="px-2 text-xs text-muted-foreground">{tables.message}</span>
          </SidebarMenuItem>
        )}
        {ready && tables.status === "ready" && tables.data.length === 0 && (
          <SidebarMenuItem>
            <span className="px-2 text-xs text-muted-foreground">No tables yet</span>
          </SidebarMenuItem>
        )}
        {ready &&
          tables.status === "ready" &&
          tables.data
            .filter((table) => !table.archived)
            .map((table) => {
              const active = current && place.table === table.key;
              return (
                <SidebarMenuItem key={table.key}>
                  <SidebarMenuButton isActive={active} onClick={() => onOpen(database.id, table.key)} aria-current={active ? "page" : undefined}>
                    <GridTableIcon />
                    <span>{table.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
        {ready && database.role === "owner" && (
          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => onNewTable(database)}>
              <PlusIcon />
              <span>New table</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        )}
      </SidebarMenuSub>
    </SidebarMenuItem>
  );
}

type Props = {
  /** The agent the console acts as (the address names it, else the first); the list is what it, the person and the team may open. */
  agent: string;
  databases: Load<Database[]>;
  place: Place;
  version: number;
  onOpen: (databaseId: string, table: string | null) => void;
  onNewDatabase: () => void;
  onNewTable: (database: Database) => void;
  className?: string;
};

/** The Databases' own sidebar, beside the app's: every database the signed-in person can open in the active team, each with its tables one level below. */
export function DatabaseSidebar({ agent, databases, place, version, onOpen, onNewDatabase, onNewTable, className }: Props) {
  return (
    <Sidebar collapsible="none" className={className} aria-label="Databases navigation">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Databases</SidebarGroupLabel>
          <SidebarGroupAction aria-label="New database" title="New database" onClick={onNewDatabase}>
            <PlusIcon />
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu>
              {databases.status === "loading" && (
                <SidebarMenuItem className="grid gap-1">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </SidebarMenuItem>
              )}
              {databases.status === "error" && (
                <SidebarMenuItem>
                  <span className="px-2 text-xs text-muted-foreground">{databases.message}</span>
                </SidebarMenuItem>
              )}
              {databases.status === "ready" && databases.data.length === 0 && (
                <SidebarMenuItem className="grid gap-2 px-2 py-1">
                  <span className="text-xs text-muted-foreground">No databases yet</span>
                  <Button variant="outline" size="sm" onClick={onNewDatabase}>
                    <PlusIcon className="size-4" />
                    New database
                  </Button>
                </SidebarMenuItem>
              )}
              {databases.status === "ready" &&
                databases.data.map((database) => (
                  <Branch key={`${agent}:${database.id}`} agent={agent} database={database} place={place} version={version} onOpen={onOpen} onNewTable={onNewTable} />
                ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
