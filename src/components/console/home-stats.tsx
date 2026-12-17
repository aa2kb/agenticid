import type { ComponentType, ReactNode } from "react";
import { Badge } from "@/components/reui/badge";
import { Frame, FramePanel } from "@/components/reui/frame";
import { sizeParts } from "@/lib/console/format";
import { weekSummary, weekTotals } from "@/lib/console/stats";
import type { HomeData } from "@/lib/console/types";
import { UserCircleIcon as AddressBookIcon } from "@/components/icons";
import { CalendarIcon as CalendarDotsIcon } from "@/components/icons";
import { EnvelopeIcon as InboxIcon } from "@/components/icons";
import { FolderIcon as SomeFilesIcon } from "@/components/icons";
import { WeekChart } from "./week-chart";

type CellProps = { title: string; Icon: ComponentType<{ className?: string }>; value: ReactNode; badge?: ReactNode; children?: ReactNode };

/** One weekly metric, its change and the supporting detail. */
function Cell({ title, Icon, value, badge, children }: CellProps) {
  return (
    <FramePanel className="min-w-0 space-y-2">
      <h2 className="flex items-center gap-2 text-sm">
        <Icon className="size-4" />{title}
      </h2>
      <div className="flex flex-wrap items-center gap-2"><strong className="text-xl">{value}</strong>{badge}</div>
      {children}
    </FramePanel>
  );
}

/** Display the metric with its unit. */
const Count = (props: { to: number; decimals?: number; suffix?: string }) => <span>{props.to.toFixed(props.decimals ?? 0)}{props.suffix}</span>;

/** The change against the week before, only when there was something to compare with. */
function Delta({ days }: { days: number[] }) {
  const { week, previous } = weekTotals(days);
  if (!previous) return null;
  const change = week - previous;
  const variant = change > 0 ? "success-light" : change < 0 ? "warning-light" : "secondary";
  return (
    <Badge variant={variant} aria-hidden="true">
      {change > 0 ? `+${change}` : change}
    </Badge>
  );
}

const Note = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

export function HomeStatsGrid({ home }: { home: HomeData }) {
  const empty = home.agentCount === 0;
  const stored = sizeParts(home.storedBytes);
  return (
    <div className="@container w-full">
      <Frame className="w-full">
        <div className="grid gap-1 @md:grid-cols-2 @4xl:grid-cols-4">
          <Cell title="Agents" Icon={AddressBookIcon} value={<Count to={home.activeAgents} />}>
            {home.deactivatedAgents > 0 && <Note>{home.deactivatedAgents} deactivated</Note>}
          </Cell>
          <Cell title="Messages, 7 days" Icon={CalendarDotsIcon} value={<Count to={weekTotals(home.days).week} />} badge={<Delta days={home.days} />}>
            {!home.deliveryOn && <Note>Delivery off</Note>}
            {!empty && (
              <>
                <p className="sr-only">{weekSummary(home.days)}</p>
                <WeekChart days={home.days} />
              </>
            )}
          </Cell>
          <Cell title="Messages, all time" Icon={InboxIcon} value={<Count to={home.messageCount} />} />
          <Cell title="Stored mail" Icon={SomeFilesIcon} value={<Count to={stored.value} decimals={stored.decimals} suffix={` ${stored.unit}`} />} />
        </div>
      </Frame>
    </div>
  );
}
