import { Link } from "@void/react";
import { useState, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent } from "@/components/ui/item";
import { useFocus } from "@/hooks/use-focus";
import { useWorkspaceSetup } from "@/hooks/use-workspace-setup";
import type { WorkspaceSetup as Setup } from "@/lib/console/types";
import { EnvelopeIcon as InboxIcon } from "@/components/icons";
import { addressPreview, pendingProps, type WorkspaceFlow } from "@/lib/workspace/form";
import { Failure, WorkspaceForm } from "./workspace-form";

function Panel({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex justify-center py-8">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          {description}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </div>
  );
}

/** A card that replaced another after a failure takes the keyboard, so the retry is one key away. */
function useRetryFocus(flow: WorkspaceFlow, id: string) {
  const [replaced] = useState(() => flow.error !== null);
  useFocus(id, replaced && flow.pending === null);
}

function OpenWorkspaces({ flow }: { flow: WorkspaceFlow }) {
  useRetryFocus(flow, `open-${flow.setup.open[0]?.orgId}`);
  return (
    <Panel title="Open a team">
      <div className="grid grid-cols-1 gap-2">
        {flow.setup.open.map(({ orgId, name }) => (
          <Item key={orgId} variant="outline" size="sm">
            <ItemContent className="min-w-0">
              <p className="text-sm font-medium wrap-anywhere">{name}</p>
            </ItemContent>
            <ItemActions>
              <Button
                id={`open-${orgId}`}
                variant="outline"
                size="sm"
                aria-label={`${flow.pending === orgId ? "Opening" : "Open"} ${name}`}
                {...pendingProps(flow)}
                onClick={() => void flow.open(orgId)}
              >
                {flow.pending === orgId ? "Opening…" : "Open"}
              </Button>
            </ItemActions>
          </Item>
        ))}
        <Failure error={flow.error?.message} />
      </div>
    </Panel>
  );
}

function CreateWorkspace({ flow }: { flow: WorkspaceFlow }) {
  return (
    <Panel title="Create your team" description={<CardDescription className="break-all">{addressPreview(flow.slug)}</CardDescription>}>
      <WorkspaceForm flow={flow} />
    </Panel>
  );
}

function SampleLink() {
  return (
    <Link href="/demo" className={buttonVariants({ variant: "outline" })}>
      Explore the sample
    </Link>
  );
}

function Unchecked({ flow }: { flow: WorkspaceFlow }) {
  useRetryFocus(flow, "check-workspaces");
  return (
    <Panel title="Could not check your teams">
      <div className="grid gap-2">
        <Button id="check-workspaces" {...pendingProps(flow)} onClick={() => void flow.check()}>
          {flow.pending === "check" ? "Checking…" : "Try again"}
        </Button>
        <SampleLink />
        <Failure error={flow.error?.message} />
      </div>
    </Panel>
  );
}

function NoWorkspace({ error }: { error: string | undefined }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <InboxIcon />
        </EmptyMedia>
        <EmptyTitle>No team yet</EmptyTitle>
        <EmptyDescription>Your account is not linked to a team.</EmptyDescription>
      </EmptyHeader>
      <Failure error={error} />
      <SampleLink />
    </Empty>
  );
}

/** What a signed-in person without an active workspace sees: open one of theirs, create one, or neither. */
export function WorkspaceSetup({ setup }: { setup: Setup }) {
  const flow = useWorkspaceSetup(setup);
  if (flow.setup.unchecked) return <Unchecked flow={flow} />;
  if (flow.setup.open.length) return <OpenWorkspaces flow={flow} />;
  return flow.setup.canCreate ? <CreateWorkspace flow={flow} /> : <NoWorkspace error={flow.error?.message} />;
}
