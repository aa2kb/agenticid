import { useState } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { driveApi } from "@/lib/drive/api";
import type { Drive, DriveNode, Place } from "@/lib/drive/types";
import type { AgentRef } from "@/lib/console/types";
import { BotIcon as ArtificialIntelligenceIcon } from "@/components/icons";
import { ChevronRightIcon } from "@/components/icons";
import { CloudIcon } from "@/components/icons";
import { FolderIcon } from "@/components/icons";
import { UserCircleIcon as UsersIcon } from "@/components/icons";
import type { Load } from "./use-load";
import { useLoad } from "./use-load";

type Target = { driveId: string; folderId: string | null };

type TreeProps = {
  agent: string;
  driveId: string;
  /** null: the top of the drive. */
  folder: DriveNode | null;
  label: string;
  place: Place;
  /** Bumped when folders are created, so open branches read again. */
  version: number;
  onOpen: (target: Target) => void;
  /** Shown above the branch's own children. */
  Icon?: typeof FolderIcon;
};

/** One folder of the tree; its subfolders load the first time it opens. */
function TreeBranch({ agent, driveId, folder, label, place, version, onOpen, Icon = FolderIcon }: TreeProps) {
  const [open, setOpen] = useState(false);
  const folderId = folder?.id ?? null;
  const [children] = useLoad(open ? `${agent}:${driveId}:${folderId}:${version}` : null, (signal) =>
    driveApi.nodes(agent, driveId, { parent: folderId }, signal).then((listing) => listing.items.filter((n) => n.kind === "folder")),
  );
  const active = place.kind === "drive" && place.driveId === driveId && place.folderId === folderId;
  return (
    <SidebarMenuItem>
      <SidebarMenuButton isActive={active} onClick={() => onOpen({ driveId, folderId })} aria-current={active ? "page" : undefined}>
        <Icon />
        <span>{label}</span>
      </SidebarMenuButton>
      <SidebarMenuAction aria-label={`${open ? "Collapse" : "Expand"} ${label}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronRightIcon className={open ? "rotate-90" : undefined} />
      </SidebarMenuAction>
      {open && (
        <SidebarMenuSub>
          {children.status === "loading" && (
            <SidebarMenuItem>
              <Skeleton className="h-6 w-full" />
            </SidebarMenuItem>
          )}
          {children.status === "error" && (
            <SidebarMenuItem>
              <span className="px-2 text-xs text-muted-foreground">{children.message}</span>
            </SidebarMenuItem>
          )}
          {children.status === "ready" && children.data.length === 0 && (
            <SidebarMenuItem>
              <span className="px-2 text-xs text-muted-foreground">No folders</span>
            </SidebarMenuItem>
          )}
          {children.status === "ready" &&
            children.data.map((child) => (
              <TreeBranch key={child.id} agent={agent} driveId={driveId} folder={child} label={child.name} place={place} version={version} onOpen={onOpen} />
            ))}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );
}

type Props = {
  agents: AgentRef[];
  agent: string;
  onAgent: (slug: string) => void;
  drives: Load<Drive[]>;
  place: Place;
  version: number;
  onOpen: (target: Target) => void;
  onDirectory: () => void;
  className?: string;
};

/** The Drive's own sidebar, beside the app's: which agent you act as, the two locations, and the folder tree. */
export function DriveSidebar({ agents, agent, onAgent, drives, place, version, onOpen, onDirectory, className }: Props) {
  const items = agents.map((a) => ({ value: a.slug, label: a.name }));
  const all = drives.status === "ready" ? drives.data : [];
  const mine = all.find((d) => d.kind === "private");
  const shared = all.filter((d) => d.kind === "shared");
  return (
    <Sidebar collapsible="none" className={className} aria-label="Drive navigation">
      <SidebarHeader>
        <Select items={items} value={agent} onValueChange={(value) => onAgent(value as string)}>
          <SelectTrigger aria-label="Act as agent" className="h-10 w-full min-w-0">
            <Avatar size="sm">
              <AvatarFallback>
                <ArtificialIntelligenceIcon className="size-3.5" />
              </AvatarFallback>
            </Avatar>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Locations</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {drives.status === "loading" && (
                <SidebarMenuItem className="grid gap-1">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </SidebarMenuItem>
              )}
              {drives.status === "error" && (
                <SidebarMenuItem>
                  <span className="px-2 text-xs text-muted-foreground">{drives.message}</span>
                </SidebarMenuItem>
              )}
              {mine && <TreeBranch key={`${agent}:${mine.id}`} agent={agent} driveId={mine.id} folder={null} label="My Drive" Icon={CloudIcon} place={place} version={version} onOpen={onOpen} />}
              {drives.status === "ready" && (
                <SidebarMenuItem>
                  <SidebarMenuButton isActive={place.kind === "directory"} onClick={onDirectory} aria-current={place.kind === "directory" ? "page" : undefined}>
                    <UsersIcon />
                    <span>Shared Drives</span>
                  </SidebarMenuButton>
                  {shared.length > 0 && (
                    <SidebarMenuSub>
                      {shared.map((d) => (
                        <TreeBranch key={`${agent}:${d.id}`} agent={agent} driveId={d.id} folder={null} label={d.name} place={place} version={version} onOpen={onOpen} />
                      ))}
                    </SidebarMenuSub>
                  )}
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
