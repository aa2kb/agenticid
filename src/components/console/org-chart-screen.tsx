import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { reportGroups, type ReportGroup } from "@/lib/console/org-chart";
import type { AgentEntry, Console } from "@/lib/console/types";
import { GitBranchIcon as HierarchyIcon } from "@/components/icons";
import { AgentLink } from "./agent-link";
import { ConsoleShell } from "./console-shell";
import { EmptyState } from "./empty-state";

function AgentRows({ console, agents }: { console: Console; agents: AgentEntry[] }) {
  return (
    <ItemGroup>
      {agents.map((agent) => (
        <Item key={agent.slug} variant="outline" size="sm">
          <ItemContent>
            <ItemTitle>
              <AgentLink console={console} agent={agent} />
            </ItemTitle>
            <ItemDescription>{agent.title || agent.team || agent.address}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <span className="text-xs text-muted-foreground">{agent.team}</span>
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}

const groupLabel = ({ manager, reports }: ReportGroup) =>
  `${manager.name}: ${reports.length} ${reports.length === 1 ? "report" : "reports"}`;

/** Reporting lines, one section per manager. Names link to profiles; the section headers only open and close. */
export function OrgChartScreen({ console, agents }: { console: Console; agents: AgentEntry[] }) {
  const { groups, alone } = reportGroups(agents);
  return (
    <ConsoleShell console={console} section="Org chart" narrow>
      {!agents.length && <EmptyState Icon={HierarchyIcon} title="No agents yet" />}
      {groups.length > 0 && (
        <Frame className="w-full">
          <FramePanel>
            <Accordion multiple defaultValue={groups.map((g) => g.key)}>
              {groups.map((group) => (
                <AccordionItem key={group.key} value={group.key}>
                  <AccordionTrigger>
                    {groupLabel(group)}
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="flex flex-col items-start gap-2">
                      {group.manager.slug && <AgentLink console={console} agent={{ slug: group.manager.slug, name: `Manager profile: ${group.manager.name}` }} />}
                      <AgentRows console={console} agents={group.reports} />
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </FramePanel>
        </Frame>
      )}
      {alone.length > 0 && (
        <Frame className="w-full">
          <FrameHeader>
            <FrameTitle>No reporting line</FrameTitle>
          </FrameHeader>
          <FramePanel>
            <AgentRows console={console} agents={alone} />
          </FramePanel>
        </Frame>
      )}
    </ConsoleShell>
  );
}
