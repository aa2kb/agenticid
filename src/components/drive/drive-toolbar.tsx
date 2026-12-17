import { Fragment } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { isViewMode } from "@/lib/drive/view";
import type { ViewMode } from "@/lib/drive/types";
import { ArrowUpIcon } from "@/components/icons";
import { GridDashboard02Icon as GridFourIcon } from "@/components/icons";
import { LayoutGridStackRightIcon as LayoutColumnsIcon } from "@/components/icons";
import { SidebarMenuIcon as LayoutSidebarRightIcon } from "@/components/icons";
import { SidebarMenuIcon as SquareBulletListIcon } from "@/components/icons";

export type Crumb = { label: string; onSelect?: () => void };

const VIEWS: { mode: ViewMode; label: string; Icon: typeof GridFourIcon }[] = [
  { mode: "grid", label: "Grid view", Icon: GridFourIcon },
  { mode: "list", label: "List view", Icon: SquareBulletListIcon },
  { mode: "column", label: "Column view", Icon: LayoutColumnsIcon },
];

type Props = {
  crumbs: Crumb[];
  onUp: (() => void) | null;
  foldersOpen: boolean;
  onToggleFolders: () => void;
  q: string;
  onQ: (q: string) => void;
  searchLabel: string;
  view: ViewMode;
  onView: (mode: ViewMode) => void;
};

/** Folder toggle, Up, breadcrumbs, name search and the three views, in one bar above the files. */
export function DriveToolbar({ crumbs, onUp, foldersOpen, onToggleFolders, q, onQ, searchLabel, view, onView }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2">
      <Tooltip>
        <TooltipTrigger
          render={<Button variant="ghost" size="icon" aria-label="Toggle folder tree" aria-pressed={foldersOpen} onClick={onToggleFolders} />}
        >
          <LayoutSidebarRightIcon className="size-4 -scale-x-100" />
        </TooltipTrigger>
        <TooltipContent>Show or hide the folder tree</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger render={<Button variant="ghost" size="icon" aria-label="Up one level" disabled={!onUp} onClick={() => onUp?.()} />}>
          <ArrowUpIcon className="size-4" />
        </TooltipTrigger>
        <TooltipContent>Up one level</TooltipContent>
      </Tooltip>
      <Breadcrumb className="min-w-0 flex-1 basis-40">
        <BreadcrumbList className="flex-nowrap overflow-hidden">
          {crumbs.map((crumb, index) => {
            const last = index === crumbs.length - 1;
            return (
              <Fragment key={`${index}:${crumb.label}`}>
                <BreadcrumbItem className="min-w-0">
                  {last || !crumb.onSelect ? (
                    <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
                  ) : (
                    <Button variant="link" size="xs" className="max-w-40 truncate px-0 text-muted-foreground" onClick={crumb.onSelect}>
                      {crumb.label}
                    </Button>
                  )}
                </BreadcrumbItem>
                {!last && <BreadcrumbSeparator />}
              </Fragment>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>
      <Input
        type="search"
        aria-label={searchLabel}
        placeholder="Search this folder"
        value={q}
        maxLength={100}
        onChange={(event) => onQ(event.target.value)}
        className="order-last w-full sm:order-none sm:w-56"
      />
      <ToggleGroup
        aria-label="View"
        variant="outline"
        spacing={0}
        value={[view]}
        onValueChange={(value) => {
          const next = value[0];
          if (isViewMode(next)) onView(next);
        }}
      >
        {VIEWS.map(({ mode, label, Icon }) => (
          <ToggleGroupItem key={mode} value={mode} aria-label={label}>
            <Icon className="size-4" />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
