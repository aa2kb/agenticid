import { Link } from "@void/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { GridFrame, type Columns } from "@/components/console/grid-frame";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameFooter, FramePanel } from "@/components/reui/frame";
import { useLoad } from "@/components/drive/use-load";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { agentHref } from "@/lib/console/links";
import type { Console } from "@/lib/console/types";
import { teamsApi, type Member, type Team } from "@/lib/teams/api";
import { ROLE_LABEL, ROLE_VARIANT, shortDate } from "@/lib/teams/view";
import { ThreeDotsMenuHorizontalIcon as DotsHorizontalIcon } from "@/components/icons";
import { GridDashboard02Icon as GridFourIcon } from "@/components/icons";
import { SidebarMenuIcon as SquareBulletListIcon } from "@/components/icons";
import { AgentLink } from "@/components/console/agent-link";
import { AgentAvatar } from "./agent-avatar";
import { ConfirmDialog } from "./team-dialogs";
import { PageBar } from "./page-bar";
import { StatusBadge } from "@/components/console/status-badge";

export type View = "cards" | "list";

/** Cards: ten rows whatever the width, so the page holds ten times the columns. */
const CARD_ROWS = 10;
const LIST_ROWS = 25;

const columnsFor = (width: number) => (width >= 1280 ? 3 : width >= 640 ? 2 : 1);

function useColumns() {
  const [columns, setColumns] = useState(3);
  useEffect(() => {
    const read = () => setColumns(columnsFor(window.innerWidth));
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return columns;
}

type Action = { kind: "role"; member: Member; role: "manager" | "member" } | { kind: "remove"; member: Member };

/** What the viewer may do to one member; an owner and an automatic team's members are fixed. */
function abilities(team: Team, member: Member) {
  const fixed = member.automatic || team.automatic || member.role === "owner";
  return { role: team.can.changeRoles && !fixed, remove: team.can.removeMembers && !fixed && !(member.role === "manager" && !team.can.changeRoles) };
}

function MemberMenu({ team, member, onAction }: { team: Team; member: Member; onAction: (action: Action) => void }) {
  const can = abilities(team, member);
  if (!can.role && !can.remove) return null;
  const other = member.role === "manager" ? "member" : "manager";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${member.name}`} />}>
        <DotsHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {can.role && <DropdownMenuItem onClick={() => onAction({ kind: "role", member, role: other })}>Make {ROLE_LABEL[other]}</DropdownMenuItem>}
        {can.remove && (
          <DropdownMenuItem variant="destructive" onClick={() => onAction({ kind: "remove", member })}>
            Remove from team
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One member as the shared card shell (Frame, as on Home): picture, name and role in the panel, the profile link and actions in the footer. */
function MemberCard({ console, team, member, onAction }: { console: Console; team: Team; member: Member; onAction: (action: Action) => void }) {
  return (
    <Frame className="min-w-0">
      <FramePanel className="flex flex-col items-center gap-3 text-center">
        <AgentAvatar name={member.name} look={member.avatar} size="lg" className="size-20" />
        <div className="flex min-w-0 max-w-full flex-col items-center gap-1">
          <h3 className="max-w-full truncate text-base font-medium">{member.name}</h3>
          <p className="max-w-full truncate text-sm text-muted-foreground">{member.title || member.slug}</p>
        </div>
        <Badge variant={ROLE_VARIANT[member.role]}>{ROLE_LABEL[member.role]}</Badge>
      </FramePanel>
      <FrameFooter className="flex-row items-center justify-between gap-2">
        <Link href={agentHref(console, member.slug)} className={buttonVariants({ variant: "outline", size: "sm" })} aria-label={`View profile of ${member.name}`}>
          View profile
        </Link>
        <MemberMenu team={team} member={member} onAction={onAction} />
      </FrameFooter>
    </Frame>
  );
}

function Cards({ console, team, members, onAction }: { console: Console; team: Team; members: Member[]; onAction: (action: Action) => void }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {members.map((member) => (
        <MemberCard key={member.agentId} console={console} team={team} member={member} onAction={onAction} />
      ))}
    </div>
  );
}

function listColumns(console: Console, team: Team, onAction: (action: Action) => void): Columns<Member> {
  return [
    {
      id: "name",
      header: "Agent",
      size: 220,
      cell: ({ row }) => (
        <span className="flex min-w-0 items-center gap-2">
          <AgentAvatar name={row.original.name} look={row.original.avatar} size="sm" />
          <AgentLink console={console} agent={{ slug: row.original.slug, name: row.original.name }} />
        </span>
      ),
    },
    { id: "title", header: "Role", size: 160, meta: { cellClassName: "truncate" }, cell: ({ row }) => row.original.title || "—" },
    { id: "team-role", header: "Team role", size: 110, cell: ({ row }) => <Badge variant={ROLE_VARIANT[row.original.role]}>{ROLE_LABEL[row.original.role]}</Badge> },
    { id: "status", header: "Status", size: 110, cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    { id: "joined", header: "Joined", size: 120, cell: ({ row }) => shortDate(row.original.joinedAt) },
    { id: "actions", header: "", size: 60, cell: ({ row }) => <MemberMenu team={team} member={row.original} onAction={onAction} /> },
  ];
}

type Props = { console: Console; team: Team; view: View; onView: (view: View) => void; q: string; onSearch: (q: string) => void; refresh: number; onChanged: () => void };

/** One team's members: search, Cards or List, and a page at a time. */
export function TeamMembers({ console, team, view, onView, q, onSearch, refresh, onChanged }: Props) {
  const columns = useColumns();
  const limit = view === "cards" ? CARD_ROWS * columns : LIST_ROWS;
  const [typed, setTyped] = useState(q);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [page, setPage] = useState(0);
  const [action, setAction] = useState<Action | null>(null);
  const first = useRef(true);

  // The search follows the typing after a short pause; a new search, team, view or width starts again from page one.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => onSearch(typed.trim()), 250);
    return () => clearTimeout(timer);
  }, [typed]);
  useEffect(() => {
    setCursors([null]);
    setPage(0);
  }, [team.id, q, limit, refresh]);

  const cursor = cursors[page] ?? null;
  const [state, reload] = useLoad(`${team.id}|${q}|${limit}|${cursor ?? ""}|${refresh}`, (signal) => teamsApi.members(team.id, { q, limit, cursor }, signal));

  const data = state.status === "ready" ? state.data : null;
  const go = (next: number) => {
    if (next > page && data?.next) setCursors((c) => [...c.slice(0, page + 1), data.next]);
    setPage(next);
  };

  const confirm = action && {
    title: action.kind === "remove" ? `Remove ${action.member.name}?` : `Make ${action.member.name} a ${ROLE_LABEL[action.role]}?`,
    description:
      action.kind === "remove"
        ? `${action.member.name} loses the access ${team.name} gives. Their history stays.`
        : action.role === "manager"
          ? "Managers can invite agents and remove Members."
          : "A Member can view the team and leave it.",
    submit: action.kind === "remove" ? "Remove" : "Change role",
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Search members" aria-label="Search members" className="w-full sm:w-72" />
        <ToggleGroup variant="outline" value={[view]} onValueChange={(next) => next[0] && onView(next[0] as View)} aria-label="Members view">
          <ToggleGroupItem value="cards" aria-label="Cards">
            <GridFourIcon />
            Cards
          </ToggleGroupItem>
          <ToggleGroupItem value="list" aria-label="List">
            <SquareBulletListIcon />
            List
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      {state.status === "error" && (
        <Alert variant="destructive">
          <AlertDescription>
            {state.message}{" "}
            <Button variant="link" size="sm" onClick={reload}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {state.status === "loading" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
          <Skeleton className="h-48" />
          <Skeleton className="hidden h-48 sm:block" />
          <Skeleton className="hidden h-48 xl:block" />
        </div>
      )}
      {data && data.members.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{q ? "No members match" : "No members yet"}</EmptyTitle>
            <EmptyDescription>{q ? "Try a different search." : "Invite an agent or create one to get started."}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {data && data.members.length > 0 && (view === "cards" ? <Cards console={console} team={team} members={data.members} onAction={setAction} /> : <GridFrame columns={listColumns(console, team, setAction)} data={data.members} emptyMessage="No members" />)}
      {data && (
        <PageBar label={data.total === 1 ? "agent" : "agents"} from={page * limit + 1} to={page * limit + data.members.length} total={data.total} hasPrevious={page > 0} hasNext={!!data.next} onPrevious={() => go(page - 1)} onNext={() => go(page + 1)} />
      )}
      {action && confirm && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setAction(null)}
          title={confirm.title}
          description={confirm.description}
          submitLabel={confirm.submit}
          destructive={action.kind === "remove"}
          run={async () => {
            if (action.kind === "remove") await teamsApi.remove(team.id, action.member.agentId);
            else await teamsApi.setRole(team.id, action.member.agentId, action.role);
            toast.success(action.kind === "remove" ? `${action.member.name} removed` : `${action.member.name} is now a ${ROLE_LABEL[action.role]}`);
            onChanged();
            reload();
          }}
        />
      )}
    </div>
  );
}
