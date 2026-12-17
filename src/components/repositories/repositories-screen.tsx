import { useRouter } from "@void/react";
import { useEffect, useState } from "react";
import { ConsoleShell } from "@/components/console/console-shell";
import { Loading, Problem } from "@/components/databases/states";
import { useLoad } from "@/components/drive/use-load";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { repositoriesHref, repositoryHref } from "@/lib/console/links";
import type { Console } from "@/lib/console/types";
import { repoApi } from "@/lib/repos/api";
import { GitBranchIcon as ArrowMixIcon } from "@/components/icons";
import { SidebarMenuIcon as LayoutSidebarRightIcon } from "@/components/icons";
import { PlusIcon } from "@/components/icons";
import { NewRepoDialog } from "./repo-dialogs";
import { RepoSidebar } from "./repo-sidebar";
import { RepoView } from "./repo-view";

/** `id` comes from the permanent link; without it the first repository opens. */
function Workspace({ console, id, onName }: { console: Console; id: string | null; onName: (name: string | undefined) => void }) {
  const router = useRouter();
  const { isMobile } = useSidebar();
  const [listOpen, setListOpen] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [repos, reload] = useLoad("repos", (signal) => repoApi.list(signal));
  const current = id ?? (repos.status === "ready" ? (repos.data[0]?.id ?? null) : null);
  // Read by id, so a permanent link answers with this person's own permissions, listed or not.
  const [repo, reloadRepo] = useLoad(current, (signal) => repoApi.get(current!, signal));
  const open = repo.status === "ready" && repo.data.id === current ? repo.data : null;

  const name = open?.name;
  useEffect(() => onName(name), [name, onName]);

  const changed = () => {
    reload();
    reloadRepo();
  };

  const sidebar = (
    <RepoSidebar console={console} repos={repos} current={current} onOpen={() => setSheetOpen(false)} onNew={() => setCreating(true)} className="h-full w-64 shrink-0" />
  );

  const body = () => {
    if (!current) {
      if (repos.status === "loading") return <Loading label="Loading your repositories" />;
      if (repos.status === "error") return <Problem title="Couldn't load your repositories" message={repos.message} retry={reload} />;
      return (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ArrowMixIcon />
            </EmptyMedia>
            <EmptyTitle>No repositories yet</EmptyTitle>
            <EmptyDescription>A new repository starts private. Share it when you’re ready.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => setCreating(true)}>New repository</Button>
          </EmptyContent>
        </Empty>
      );
    }
    if (repo.status === "error")
      return <Problem title="This repository isn't available" message={repo.message} retry={() => void router.visit(repositoriesHref())} label="Show repositories" />;
    if (!open) return <Loading label="Loading the repository" />;
    return <RepoView key={open.id} repo={open} identity={console.account?.name ?? "You"} onChanged={changed} />;
  };

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1">
      {!isMobile && listOpen && sidebar}
      {isMobile && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Repositories navigation</SheetTitle>
              <SheetDescription>Choose a repository</SheetDescription>
            </SheetHeader>
            {sidebar}
          </SheetContent>
        </Sheet>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Toggle the repository list"
                  aria-pressed={isMobile ? sheetOpen : listOpen}
                  onClick={() => (isMobile ? setSheetOpen(true) : setListOpen((value) => !value))}
                />
              }
            >
              <LayoutSidebarRightIcon className="size-4 -scale-x-100" />
            </TooltipTrigger>
            <TooltipContent>Show or hide the repository list</TooltipContent>
          </Tooltip>
          <Button size="sm" onClick={() => setCreating(true)}>
            <PlusIcon />
            New repository
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">{body()}</div>
      </div>
      <NewRepoDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(made) => {
          setCreating(false);
          setSheetOpen(false);
          reload();
          void router.visit(repositoryHref(console, made.id));
        }}
      />
    </div>
  );
}

/** Repositories: the ones you own and the ones shared with you, in the console's shell at full width. */
export function RepositoriesScreen({ console, repo }: { console: Console; repo: string | null }) {
  const [name, setName] = useState<string | undefined>(undefined);
  return (
    <ConsoleShell console={console} section="Repositories" crumb={repo ? name : undefined} fill>
      <Workspace console={console} id={repo} onName={setName} />
    </ConsoleShell>
  );
}
