import { Link } from "@void/react";
import type { ReactNode } from "react";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { buttonVariants } from "@/components/ui/button";
import { inboxHref } from "@/lib/console/links";
import type { AgentEntry, AgentKey, Console } from "@/lib/console/types";
import { UserCircleIcon as AddressBookIcon } from "@/components/icons";
import { AgentKeys } from "./agent-keys";
import { AgentLink } from "./agent-link";
import { ConsoleShell } from "./console-shell";
import { CopyButton } from "./copy-button";
import { EmptyState } from "./empty-state";
import { StatusBadge } from "./status-badge";

type Props = { console: Console; agent: AgentEntry | null; reports: AgentEntry[]; keys?: AgentKey[] | null };

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="contents">
      <span className="text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-1">{children}</div>
    </div>
  );
}

function Profile({ console, agent, reports }: Omit<Props, "agent" | "keys"> & { agent: AgentEntry }) {
  return (
    <Frame className="w-full">
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <FrameTitle>
          <h2>{agent.name}</h2>
        </FrameTitle>
        <StatusBadge status={agent.status} />
      </FrameHeader>
      <FramePanel>
        <div className="flex flex-col items-start gap-4">
          <div className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-sm">
            <Field label="Role">{agent.title || "—"}</Field>
            <Field label="Department">{agent.team || "—"}</Field>
            <Field label="Manager">{agent.manager ? <AgentLink console={console} agent={agent.manager} /> : "—"}</Field>
            <Field label="Address">
              <span className="truncate">{agent.address}</span>
              <CopyButton value={agent.address} label="Copy address" />
            </Field>
            <Field label="Reports">
              {reports.length ? reports.map((r) => <AgentLink key={r.slug} console={console} agent={r} />) : "—"}
            </Field>
            <Field label="Messages">{agent.messageCount}</Field>
          </div>
          <Link href={inboxHref(console, { agent: agent.slug })} className={buttonVariants({ variant: "outline" })}>
            Open mail
          </Link>
        </div>
      </FramePanel>
    </Frame>
  );
}

/** One agent: who it is, whom it reports to, where its mail goes and, for team admins, its API keys. */
export function AgentScreen({ console, agent, reports, keys }: Props) {
  return (
    <ConsoleShell console={console} section="Agents" crumb={agent?.name} narrow>
      {agent ? (
        <div className="flex flex-col gap-4">
          <Profile console={console} agent={agent} reports={reports} />
          {keys && agent.status === "active" && <AgentKeys key={agent.slug} slug={agent.slug} initial={keys} />}
        </div>
      ) : (
        <EmptyState Icon={AddressBookIcon} title="Agent not found" />
      )}
    </ConsoleShell>
  );
}
