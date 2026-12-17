import { Link } from "@void/react";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { filterAgents } from "@/lib/console/filter-agents";
import { agentRowId, inboxHref } from "@/lib/console/links";
import type { AgentCreation, AgentEntry, Console } from "@/lib/console/types";
import { AgentLink } from "./agent-link";
import { ConsoleShell } from "./console-shell";
import { CopyButton } from "./copy-button";
import { GridFrame, type Columns } from "./grid-frame";
import { NewAgent } from "./new-agent";
import { StatusBadge } from "./status-badge";

/** `creation` is absent where nothing can be added (the sample, or no workspace yet). */
type Props = { console: Console; agents: AgentEntry[]; creation?: AgentCreation | null };
type Option = { value: string; label: string };

const STATUSES: Option[] = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "deactivated", label: "Deactivated" },
];

const teamOptions = (agents: AgentEntry[]): Option[] => [
  { value: "all", label: "All departments" },
  ...[...new Set(agents.map((a) => a.team).filter(Boolean))].sort().map((team) => ({ value: team, label: team })),
];

/**
 * Names can be 80 characters long: clip them at the column edge instead of running into the next one.
 * The column sizes add up to 940, so the table fits at 1280 with the sidebar open; the address clips.
 */
const CLIP = { cellClassName: "truncate" };

const columns = (console: Console): Columns<AgentEntry> => [
  { id: "name", header: "Agent", size: 170, meta: CLIP, cell: ({ row }) => <AgentLink console={console} agent={row.original} id={agentRowId(row.original.slug)} /> },
  {
    id: "manager",
    header: "Manager",
    size: 140,
    meta: CLIP,
    cell: ({ row }) => (row.original.manager ? <AgentLink console={console} agent={row.original.manager} /> : "—"),
  },
  { id: "team", header: "Department", size: 110, meta: CLIP, cell: ({ row }) => row.original.team || "—" },
  {
    id: "address",
    header: "Address",
    size: 230,
    cell: ({ row }) => (
      <span className="flex items-center gap-1">
        <span className="truncate" title={row.original.address}>
          {row.original.address}
        </span>
        <CopyButton value={row.original.address} label={`Copy ${row.original.address}`} />
      </span>
    ),
  },
  { id: "status", header: "Status", size: 100, cell: ({ row }) => <StatusBadge status={row.original.status} /> },
  { id: "messages", header: "Messages", size: 90, cell: ({ row }) => row.original.messageCount },
  {
    id: "open",
    header: "",
    size: 100,
    cell: ({ row }) => (
      <Link href={inboxHref(console, { agent: row.original.slug })} className={buttonVariants({ variant: "ghost", size: "sm" })}>
        Open mail
      </Link>
    ),
  },
];

function Filter({ label, options, value, onChange }: { label: string; options: Option[]; value: string; onChange: (value: string) => void }) {
  return (
    <Select items={options} value={value} onValueChange={(next) => onChange(next as string)}>
      <SelectTrigger aria-label={label} className="w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function AgentsScreen({ console, agents, creation }: Props) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [team, setTeam] = useState("all");
  // A new agent must be in the list, whatever was being filtered.
  const showAll = () => {
    setSearch("");
    setStatus("all");
    setTeam("all");
  };
  return (
    <ConsoleShell console={console} section="Agents" actions={creation && <NewAgent creation={creation} onAdded={showAll} />}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="agent-search">Search</Label>
          <Input id="agent-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} className="w-64" />
        </div>
        <Filter label="Filter by department" options={teamOptions(agents)} value={team} onChange={setTeam} />
        <Filter label="Filter by status" options={STATUSES} value={status} onChange={setStatus} />
      </div>
      <GridFrame
        columns={columns(console)}
        data={filterAgents(agents, search, status, team)}
        pinned="name"
        emptyMessage={agents.length ? "No matching agents" : "No agents yet"}
      />
    </ConsoleShell>
  );
}
