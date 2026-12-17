import type { ReactNode } from "react";
import { ItemBaseContext } from "@/components/items/item-base";
import { WorkspaceSetup } from "@/components/console/workspace-setup";
import { Badge } from "@/components/reui/badge";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSidebarOpen } from "@/hooks/use-sidebar-open";
import { PRODUCT_NAME } from "@/lib/brand";
import type { Section } from "@/lib/console/nav";
import type { Console } from "@/lib/console/types";
import { AppTheme, useAppTheme } from "@/components/console/app-theme";
import { AppSidebar } from "./app-sidebar";
import { SiteHeader } from "./site-header";

const NO_CHOICE = { open: [], canCreate: false };

type ShellProps = {
  console: Console;
  section: Section;
  /** What is open on the page, as the last breadcrumb. */
  crumb?: string;
  actions?: ReactNode;
  narrow?: boolean;
  /** The screen takes the whole pane (no page title, padding or footer) and scrolls inside itself: Drive. */
  fill?: boolean;
  children: ReactNode;
};

/** The stock toast follows the shell's appearance (light, dark or the device's). */
function ShellToaster() {
  return <Toaster theme={useAppTheme().appearance} />;
}

/** A readable column in the middle of the pane, for screens that are not a wide table. */
function Column({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-5">{children}</div>;
}

/** Shared navigation for the signed-in console and sample data. */
function Frame({ console, section, crumb, actions, narrow, fill, children }: ShellProps) {
  const [open, setOpen] = useSidebarOpen();
  // Without a workspace the screen's own controls have nothing to act on.
  const setup = console.mode === "live" && !console.workspaceName ? (console.setup ?? NO_CHOICE) : null;
  const page = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl leading-6 font-semibold tracking-tight">{section}</h1>
          {console.mode === "sample" && <Badge variant="warning-light">Sample data</Badge>}
        </div>
        {!setup && actions && <div className="flex min-w-0 items-center gap-2">{actions}</div>}
      </div>
      {setup ? <WorkspaceSetup setup={setup} /> : children}
    </>
  );
  const filled = fill && !setup;
  return (
    <TooltipProvider>
      <SidebarProvider open={open} onOpenChange={setOpen} className={filled ? "h-svh min-h-0 overflow-hidden" : undefined}>
        <AppSidebar console={console} section={section} within={Boolean(crumb)} />
        <SidebarInset className={filled ? "min-h-0 min-w-0 overflow-hidden" : "min-w-0"}>
          <SiteHeader console={console} section={section} crumb={crumb} />
          <Separator />
          {filled ? (
            <div className="flex min-h-0 min-w-0 flex-1">{children}</div>
          ) : (
            <>
              <div className="flex min-w-0 flex-1 flex-col gap-5 px-4 py-4 md:px-6 md:py-5">
                {narrow ? <Column>{page}</Column> : page}
              </div>
              <Separator />
              <footer className="px-4 py-2.5 md:px-6">
                <p className="text-center text-xs text-muted-foreground md:text-left">2026 © {PRODUCT_NAME}</p>
              </footer>
            </>
          )}
        </SidebarInset>
      </SidebarProvider>
      <ShellToaster />
    </TooltipProvider>
  );
}

/** The frame inside the Agentframe app theme (docs/agentframe-theme.md): every console screen, sample or signed in. */
export function ConsoleShell(props: ShellProps) {
  return (
    <AppTheme>
      <ItemBaseContext.Provider value={props.console.basePath}>
        <Frame {...props} />
      </ItemBaseContext.Provider>
    </AppTheme>
  );
}
