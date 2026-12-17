import type { RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useWorkspaceSetup } from "@/hooks/use-workspace-setup";
import { addressPreview, pendingProps } from "@/lib/workspace/form";
import { Failure, WorkspaceForm } from "./workspace-form";

/** Mounted only while the dialog is open, so it starts empty each time. */
function NewWorkspace() {
  const flow = useWorkspaceSetup({ open: [], canCreate: true });
  const { created } = flow;
  return (
    <>
      <DialogHeader>
        <DialogTitle>New team</DialogTitle>
        <DialogDescription className="break-all">{addressPreview(flow.slug)}</DialogDescription>
      </DialogHeader>
      {created ? (
        <div className="grid gap-2">
          <Button {...pendingProps(flow)} onClick={() => void flow.open(created.orgId)}>
            {flow.pending === created.orgId ? "Opening…" : `Open ${created.name}`}
          </Button>
          <Failure error={flow.error?.message} />
        </div>
      ) : (
        <WorkspaceForm flow={flow} />
      )}
    </>
  );
}

type Props = { open: boolean; onOpenChange: (open: boolean) => void; finalFocus: RefObject<HTMLButtonElement | null> };

export function NewWorkspaceDialog({ open, onOpenChange, finalFocus }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent finalFocus={finalFocus}>
        <NewWorkspace />
      </DialogContent>
    </Dialog>
  );
}
