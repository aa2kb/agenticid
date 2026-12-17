import { Link } from "@void/react";
import type { ReactNode } from "react";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { actionLabel, formatTime } from "@/lib/console/format";
import { agentHref, settingsHref, type ScreenHref } from "@/lib/console/links";
import type { Console, HomeData } from "@/lib/console/types";

type Row = { key: string; title: string; detail: string; href: ScreenHref | ReturnType<typeof agentHref> };

function List({ title, empty, rows, footer }: { title: string; empty: string; rows: Row[]; footer?: ReactNode }) {
  return (
    <Frame className="min-w-0">
      <FrameHeader>
        <FrameTitle>
          <h2>{title}</h2>
        </FrameTitle>
      </FrameHeader>
      <FramePanel>
        {rows.length ? (
          <ItemGroup>
            {rows.map((row) => (
              <Item key={row.key} size="sm" render={<Link href={row.href} />}>
                <ItemContent className="min-w-0">
                  <ItemTitle>{row.title}</ItemTitle>
                  <ItemDescription>{row.detail}</ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        ) : (
          <p className="text-sm text-muted-foreground">{empty}</p>
        )}
        {footer}
      </FramePanel>
    </Frame>
  );
}

const messageCount = (n: number) => `${n} message${n === 1 ? "" : "s"}`;

/** Below the numbers: where the mail goes, and what changed last. */
export function HomeLists({ console, home }: { console: Console; home: HomeData }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <List
        title="Busiest agents, 30 days"
        empty="No mail in the last 30 days"
        rows={home.busiest.map((a) => ({ key: a.slug, title: a.name, detail: messageCount(a.count), href: agentHref(console, a.slug) }))}
      />
      <List
        title="Recent activity"
        empty="Nothing recorded yet"
        rows={home.activity.map((a) => ({ key: a.id, title: actionLabel(a.action), detail: `${a.target} · ${formatTime(a.at)}`, href: settingsHref(console, { panel: "audit" }) }))}
      />
    </div>
  );
}
