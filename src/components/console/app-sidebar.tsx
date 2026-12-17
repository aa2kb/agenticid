import { Link } from "@void/react";
import { Badge } from "@/components/reui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { homeHref } from "@/lib/console/links";
import { pagesFor, type Section } from "@/lib/console/nav";
import type { Console } from "@/lib/console/types";
import { UserPlusIcon as AddUserIcon } from "@/components/icons";
import { WorkspaceMark } from "./workspace-mark";
import { WorkspaceSwitcher } from "./workspace-switcher";

function Soon({ className }: { className?: string }) {
  return (
    <Badge variant="secondary" size="sm" radius="full" className={className}>
      Soon
    </Badge>
  );
}

/** Shared sidebar: the workspace switcher, one navigation group, and what is not built yet marked "Soon". */
export function AppSidebar({ console, section, within }: { console: Console; section: Section; within: boolean }) {
  const { setOpenMobile } = useSidebar();
  const close = () => setOpenMobile(false);
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="pb-0">
        <SidebarMenu>
          <SidebarMenuItem>
            {console.mode === "live" && console.orgId && console.workspaceName ? (
              <WorkspaceSwitcher key={console.orgId} orgId={console.orgId} name={console.workspaceName} />
            ) : (
              <SidebarMenuButton size="lg" className="gap-2.5" render={<Link href={homeHref(console)} onClick={close} />}>
                <WorkspaceMark name={console.workspaceName ?? "No team"} />
              </SidebarMenuButton>
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label="Console">
              <SidebarMenu className="gap-0.25">
                {pagesFor(console).map(({ title, href, Icon }) => {
                  const active = title === section;
                  return (
                    <SidebarMenuItem key={title}>
                      <SidebarMenuButton
                        tooltip={title}
                        isActive={active}
                        render={<Link href={href(console)} onClick={close} aria-current={active ? (within ? "true" : "page") : undefined} />}
                      >
                        <Icon />
                        <span>{title}</span>
                      </SidebarMenuButton>
                      {title === "Settings" && (
                        <SidebarMenuSub>
                          <SidebarMenuSubItem>
                            <SidebarMenuSubButton aria-disabled="true">
                              <span className="truncate">Members</span>
                              <Soon className="ml-auto" />
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        </SidebarMenuSub>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <div className="px-2">
          <Separator />
        </div>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="sm" disabled>
              <AddUserIcon />
              <span>Invite Team</span>
            </SidebarMenuButton>
            <SidebarMenuBadge>
              <Soon />
            </SidebarMenuBadge>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
