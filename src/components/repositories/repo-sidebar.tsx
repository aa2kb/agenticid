import { Link } from "@void/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { repositoryHref } from "@/lib/console/links";
import type { Console } from "@/lib/console/types";
import type { ApiRepo } from "@/lib/repos/api";
import { FolderIcon } from "@/components/icons";
import { PlusIcon } from "@/components/icons";
import type { Load } from "@/components/drive/use-load";

type Props = {
  console: Console;
  repos: Load<ApiRepo[]>;
  /** The open repository's id. */
  current: string | null;
  onOpen: () => void;
  onNew: () => void;
  className?: string;
};

/** One collection, expandable: its repositories as permanent links one level below. */
function Collection({ console, label, empty, repos, current, onOpen }: Pick<Props, "console" | "current" | "onOpen"> & { label: string; empty: string; repos: ApiRepo[] }) {
  const [open, setOpen] = useState(true);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton aria-expanded={open} onClick={() => setOpen(!open)}>
        <FolderIcon />
        <span>{label}</span>
      </SidebarMenuButton>
      {open && (
        <SidebarMenuSub>
          {repos.length === 0 && (
            <SidebarMenuSubItem>
              <span className="px-2 text-xs text-muted-foreground">{empty}</span>
            </SidebarMenuSubItem>
          )}
          {repos.map((repo) => (
            <SidebarMenuSubItem key={repo.id}>
              <SidebarMenuSubButton isActive={repo.id === current} render={<Link href={repositoryHref(console, repo.id)} onClick={onOpen} aria-current={repo.id === current ? "page" : undefined} />}>
                <span>{repo.name}</span>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );
}

/** The Repositories' own sidebar, beside the app's: what you own and what is shared with you. */
export function RepoSidebar({ console, repos, current, onOpen, onNew, className }: Props) {
  // A repository you do not own is one shared with you.
  const owned = repos.status === "ready" ? repos.data.filter((r) => r.role === "owner") : [];
  const shared = repos.status === "ready" ? repos.data.filter((r) => r.role !== "owner") : [];
  return (
    <Sidebar collapsible="none" className={className} aria-label="Repositories navigation">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Repositories</SidebarGroupLabel>
          <SidebarGroupAction aria-label="New repository" title="New repository" onClick={onNew}>
            <PlusIcon />
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu>
              {repos.status === "loading" && (
                <SidebarMenuItem className="grid gap-1">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </SidebarMenuItem>
              )}
              {repos.status === "error" && (
                <SidebarMenuItem>
                  <span className="px-2 text-xs text-muted-foreground">{repos.message}</span>
                </SidebarMenuItem>
              )}
              {repos.status === "ready" && (
                <>
                  <Collection console={console} label="My repositories" empty="None yet" repos={owned} current={current} onOpen={onOpen} />
                  <Collection console={console} label="Shared with me" empty="Nothing shared yet" repos={shared} current={current} onOpen={onOpen} />
                </>
              )}
              {repos.status === "ready" && repos.data.length === 0 && (
                <SidebarMenuItem className="px-2 py-1">
                  <Button variant="outline" size="sm" onClick={onNew}>
                    <PlusIcon />
                    New repository
                  </Button>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
