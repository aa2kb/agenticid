import { useRef, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenuButton, useSidebar } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkspaceSetup } from "@/hooks/use-workspace-setup";
import type { WorkspaceSetup } from "@/lib/console/types";
import type { WorkspaceFlow } from "@/lib/workspace/form";
import { WORKSPACE_LIMIT_MESSAGE } from "@/lib/workspace/rules";
import { ChevronDownIcon as ChevronsUpDownIcon } from "@/components/icons";
import { PlusIcon as PlusOutlineIcon } from "@/components/icons";
import { NewWorkspaceDialog } from "./new-workspace-dialog";
import { Failure } from "./workspace-form";
import { WorkspaceMark } from "./workspace-mark";

const NOT_OPEN = "Creating teams isn't open to your account yet.";

/** The person's workspaces, a check on the open one. Choosing another opens it and loads the console again. */
function Choices({ flow, current, listed, loaded }: { flow: WorkspaceFlow; current: string; listed: WorkspaceSetup["open"]; loaded: boolean }) {
  const opening = flow.pending !== null && flow.pending !== "check";
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Teams</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={current} onValueChange={(orgId: string) => orgId !== current && void flow.open(orgId)}>
        {listed.map(({ orgId, name }) => (
          <DropdownMenuRadioItem key={orgId} value={orgId} closeOnClick={orgId === current} disabled={opening && flow.pending !== orgId}>
            <span className="truncate">{flow.pending === orgId ? `Opening ${name}…` : name}</span>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      {!loaded && (
        <DropdownMenuItem disabled>
          <Skeleton className="h-5 w-32" />
          <span className="sr-only">Loading teams</span>
        </DropdownMenuItem>
      )}
    </DropdownMenuGroup>
  );
}

function Unchecked({ flow }: { flow: WorkspaceFlow }) {
  return (
    <DropdownMenuGroup>
      <div className="px-1.5 py-1">
        <Failure error="Could not check your teams" />
      </div>
      <DropdownMenuItem closeOnClick={false} onClick={() => void flow.check()}>
        {flow.pending === "check" ? "Checking…" : "Try again"}
      </DropdownMenuItem>
    </DropdownMenuGroup>
  );
}

/** Sidebar header of the signed-in console: switch workspace, or create another one (docs/workspaces.md). */
export function WorkspaceSwitcher({ orgId, name }: { orgId: string; name: string }) {
  const { isMobile } = useSidebar();
  const [initial] = useState<WorkspaceSetup>(() => ({ open: [{ orgId, name }], canCreate: false }));
  const flow = useWorkspaceSetup(initial);
  const [creating, setCreating] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  /** The list has been read; until then only the open workspace is known. */
  const loaded = flow.setup !== initial;
  const unchecked = flow.setup.unchecked === true;
  const reason = !loaded || unchecked || flow.setup.canCreate ? null : flow.setup.atLimit ? WORKSPACE_LIMIT_MESSAGE : NOT_OPEN;

  // Read the list the first time the menu opens (and again after a failed read).
  const onOpenChange = (open: boolean) => {
    if (open && (!loaded || unchecked)) void flow.check();
  };

  return (
    <>
      <DropdownMenu onOpenChange={onOpenChange}>
        <DropdownMenuTrigger ref={trigger} render={<SidebarMenuButton size="lg" className="gap-2.5" />}>
          <WorkspaceMark name={name} />
          <ChevronsUpDownIcon className="ml-auto size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side={isMobile ? "bottom" : "right"} sideOffset={4} className="w-60">
          <Choices flow={flow} current={orgId} listed={unchecked ? initial.open : flow.setup.open} loaded={loaded} />
          {unchecked && <Unchecked flow={flow} />}
          {flow.error && (
            <div className="px-1.5 py-1">
              <Failure error={flow.error.message} />
            </div>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem disabled={!flow.setup.canCreate} onClick={() => setCreating(true)}>
              <PlusOutlineIcon />
              <span className="grid">
                New team
                {reason && <span className="text-xs">{reason}</span>}
              </span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <NewWorkspaceDialog open={creating} onOpenChange={setCreating} finalFocus={trigger} />
    </>
  );
}
