import { TabsScroller } from "./tabs-scroller";
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { actionLabel, formatTime } from "@/lib/console/format";
import type { ApiKeyEntry, AuditEntry, Console, Member, SettingsData } from "@/lib/console/types";
import { Settings01Icon as GearIcon } from "@/components/icons";
import { ConsoleShell } from "./console-shell";
import { EmptyState } from "./empty-state";
import { GridFrame, type Columns } from "./grid-frame";

const PANELS = [
  { value: "members", label: "Members" },
  { value: "keys", label: "API keys" },
  { value: "domains", label: "Domains" },
  { value: "billing", label: "Billing" },
  { value: "audit", label: "Audit" },
];

const memberColumns: Columns<Member> = [
  { id: "name", header: "Name", size: 180, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
  { id: "email", header: "Email", size: 260, cell: ({ row }) => row.original.email },
  { id: "role", header: "Role", size: 100, cell: ({ row }) => row.original.role },
];

const keyColumns: Columns<ApiKeyEntry> = [
  { id: "name", header: "Agent", size: 180, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
  { id: "prefix", header: "Key", size: 140, cell: ({ row }) => <span className="font-mono text-xs">{row.original.prefix}…</span> },
  { id: "scope", header: "Scope", size: 120, cell: ({ row }) => <span className="font-mono text-xs">{row.original.scope}</span> },
  { id: "used", header: "Last used", size: 160, cell: ({ row }) => (row.original.lastUsedAt ? formatTime(row.original.lastUsedAt) : "Never") },
];

const domainColumns: Columns<NonNullable<SettingsData["domain"]>> = [
  { id: "name", header: "Domain", size: 200, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
  { id: "type", header: "Type", size: 100, cell: () => "Shared" },
  { id: "pattern", header: "Addresses", size: 300, cell: ({ row }) => row.original.addressPattern },
];

const auditColumns: Columns<AuditEntry> = [
  { id: "time", header: "Time", size: 160, cell: ({ row }) => formatTime(row.original.at) },
  { id: "action", header: "Action", size: 180, cell: ({ row }) => actionLabel(row.original.action) },
  { id: "actor", header: "By", size: 160, cell: ({ row }) => row.original.actor },
  { id: "target", header: "Target", size: 280, cell: ({ row }) => <span className="truncate">{row.original.target}</span> },
];

const notAvailable = (what: string) => <EmptyState Icon={GearIcon} title={`${what} coming soon`} />;

/** Read-only workspace settings. A panel says so when its feature is not built. */
export function SettingsScreen({ console, settings, openOn }: { console: Console; settings: SettingsData; openOn?: string }) {
  const [panel, setPanel] = useState(PANELS.find((p) => p.value === openOn)?.value ?? (settings.members ? "members" : "domains"));
  return (
    <ConsoleShell console={console} section="Settings">
      <Tabs value={panel} onValueChange={(value) => setPanel(value as string)} className="min-w-0">
        <TabsScroller>
          <TabsList aria-label="Settings">
            {PANELS.map((p) => (
              <TabsTrigger key={p.value} value={p.value}>
                {p.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </TabsScroller>
        <TabsContent value="members">
          {settings.members ? <GridFrame columns={memberColumns} data={settings.members} emptyMessage="No members" /> : notAvailable("Members are")}
        </TabsContent>
        <TabsContent value="keys">
          {settings.apiKeys ? <GridFrame columns={keyColumns} data={settings.apiKeys} emptyMessage="No API keys" /> : notAvailable("API keys are")}
        </TabsContent>
        <TabsContent value="domains">
          <GridFrame columns={domainColumns} data={settings.domain ? [settings.domain] : []} emptyMessage="No domain" />
        </TabsContent>
        <TabsContent value="billing">{notAvailable("Billing is")}</TabsContent>
        <TabsContent value="audit">
          <GridFrame columns={auditColumns} data={settings.audit} emptyMessage="Nothing recorded yet" scrollHint="Scroll sideways to see all columns" />
        </TabsContent>
      </Tabs>
    </ConsoleShell>
  );
}
