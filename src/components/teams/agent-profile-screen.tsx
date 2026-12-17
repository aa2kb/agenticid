import { Link } from "@void/react";
import { ItemLinkButton } from "@/components/items/item-link-button";
import { useState } from "react";
import { toast } from "sonner";
import { AgentKeys } from "@/components/console/agent-keys";
import { AgentLink } from "@/components/console/agent-link";
import { ConsoleShell } from "@/components/console/console-shell";
import { CopyButton } from "@/components/console/copy-button";
import { EmptyState } from "@/components/console/empty-state";
import { StatusBadge } from "@/components/console/status-badge";
import { useLoad } from "@/components/drive/use-load";
import { Frame, FramePanel } from "@/components/reui/frame";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Avatar } from "@/lib/agent/avatar";
import { inboxHref } from "@/lib/console/links";
import type { AgentEntry, AgentKey, Console } from "@/lib/console/types";
import { failureText, teamsApi, type ActivityType } from "@/lib/teams/api";
import { UserCircleIcon as AddressBookIcon } from "@/components/icons";
import { AgentActivity } from "./agent-activity";
import { AgentAvatar } from "./agent-avatar";
import { AgentTeams } from "./agent-teams";
import { AvatarEditor } from "./avatar-editor";

type Props = { console: Console; agent: AgentEntry | null; reports: AgentEntry[]; keys?: AgentKey[] | null };
type Tab = "all" | "email" | "files" | "teams" | "calendar" | "tasks" | "databases" | "repositories" | "comments" | "searches" | "profile";

const TABS: { value: Tab; label: string; type: ActivityType | null }[] = [
  { value: "all", label: "All activity", type: null },
  { value: "email", label: "Email", type: "email" },
  { value: "files", label: "Files", type: "file" },
  { value: "teams", label: "Teams", type: "team" },
  { value: "calendar", label: "Calendar", type: "calendar" },
  { value: "tasks", label: "Tasks", type: "tasks" },
  { value: "databases", label: "Databases", type: "database" },
  { value: "repositories", label: "Repositories", type: "repo" },
  { value: "comments", label: "Comments", type: "comment" },
  { value: "searches", label: "Searches", type: "search" },
  { value: "profile", label: "Profile", type: "profile" },
];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="contents">
      <span className="text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-1">{children}</div>
    </div>
  );
}

function Details({ console, agent, reports }: { console: Console; agent: AgentEntry; reports: AgentEntry[] }) {
  return (
    <Frame className="w-full">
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
            <Field label="Reports">{reports.length ? reports.map((r) => <AgentLink key={r.slug} console={console} agent={r} />) : "—"}</Field>
            <Field label="Messages">{agent.messageCount}</Field>
          </div>
          <Link href={inboxHref(console, { agent: agent.slug })} className={buttonVariants({ variant: "outline", size: "sm" })}>
            Open mail
          </Link>
        </div>
      </FramePanel>
    </Frame>
  );
}

function Profile({ console, agent, reports, keys }: Props & { agent: AgentEntry }) {
  const [version, setVersion] = useState(0);
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [state] = useLoad(`profile|${agent.slug}|${version}`, (signal) => teamsApi.profile(agent.slug, signal));

  if (state.status === "error")
    return (
      <Alert variant="destructive">
        <AlertDescription>{state.message}</AlertDescription>
      </Alert>
    );
  if (state.status === "loading") return <Skeleton className="h-40" />;

  const profile = state.data;
  const look = avatar ?? profile.agent.avatar;
  const counts: Partial<Record<Tab, number>> = { all: profile.counts.all, email: profile.counts.email, files: profile.counts.files, teams: profile.teams.length, calendar: profile.counts.calendar, tasks: profile.counts.tasks, databases: profile.counts.databases, repositories: profile.counts.repositories, comments: profile.counts.comments, searches: profile.counts.searches };
  const changed = () => setVersion((n) => n + 1);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-4">
        {profile.can.editAvatar ? (
          <AvatarEditor
            name={agent.name}
            value={look}
            applyLabel="Save avatar"
            error={saveError}
            onApply={async (next) => {
              setSaveError(null);
              try {
                const saved = await teamsApi.saveAvatar(agent.slug, next);
                setAvatar(saved.avatar);
                toast.success("Avatar saved");
              } catch (failure) {
                setSaveError(failureText(failure));
                throw failure;
              }
            }}
          />
        ) : (
          <AgentAvatar name={agent.name} look={look} className="size-24" />
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl leading-6 font-semibold tracking-tight">{agent.name}</h2>
            <StatusBadge status={agent.status} />
          </div>
          <p className="truncate text-sm text-muted-foreground">{agent.title || agent.address}</p>
          <div>
            <ItemLinkButton itemRef={`agent/${agent.slug}`} agent={null} />
          </div>
        </div>
      </div>
      <Tabs value={tab} onValueChange={(next) => setTab(next as Tab)}>
        <TabsList className="max-w-full flex-wrap gap-1 group-data-horizontal/tabs:h-auto">
          {TABS.filter((t) => t.value !== "email" || profile.can.viewEmail).map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="h-6.5">
              {t.label}
              {counts[t.value] !== undefined && <span className="text-xs text-muted-foreground">{counts[t.value]}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.filter((t) => t.value !== "teams" && t.value !== "profile").map((t) => (
          <TabsContent key={t.value} value={t.value} className="pt-2">
            <AgentActivity console={console} slug={agent.slug} type={t.type} refresh={version} />
          </TabsContent>
        ))}
        <TabsContent value="teams" className="pt-2">
          <AgentTeams console={console} slug={agent.slug} teams={profile.teams} refresh={version} onChanged={changed} />
        </TabsContent>
        <TabsContent value="profile" className="flex flex-col gap-4 pt-2">
          <Details console={console} agent={agent} reports={reports} />
          {keys && agent.status === "active" && <AgentKeys key={agent.slug} slug={agent.slug} initial={keys} />}
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** One agent: its avatar (editable by those who may), All activity, Email, Files, Teams and Profile. */
export function AgentProfileScreen(props: Props) {
  const { agent } = props;
  return (
    <ConsoleShell console={props.console} section="Agents" crumb={agent?.name} narrow>
      {agent ? <Profile key={agent.slug} {...props} agent={agent} /> : <EmptyState Icon={AddressBookIcon} title="Agent not found" />}
    </ConsoleShell>
  );
}
