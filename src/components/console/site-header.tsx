import { Link } from "@void/react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { homeHref } from "@/lib/console/links";
import { PAGES, type Section } from "@/lib/console/nav";
import type { Console } from "@/lib/console/types";
import { AccountMenu } from "./account-menu";
import { SearchMenu } from "./search-menu";

/** Workspace › page (› what is open on it). */
function Trail({ console, section, crumb }: { console: Console; section: Section; crumb?: string }) {
  const parent = PAGES.find((page) => page.title === section);
  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {console.workspaceName && (
          <>
            <BreadcrumbItem className="hidden min-w-0 md:inline-flex">
              <BreadcrumbLink render={<Link href={homeHref(console)} />}>{console.workspaceName}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="hidden md:block" />
          </>
        )}
        {crumb && parent ? (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href={parent.href(console)} />}>{section}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="truncate">{crumb}</BreadcrumbPage>
            </BreadcrumbItem>
          </>
        ) : (
          <BreadcrumbItem>
            <BreadcrumbPage>{section}</BreadcrumbPage>
          </BreadcrumbItem>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

export function SiteHeader({ console, section, crumb }: { console: Console; section: Section; crumb?: string }) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 px-4 md:px-6">
      <SidebarTrigger className="-ml-1" />
      <Trail console={console} section={section} crumb={crumb} />
      <div className="ml-auto flex items-center gap-2">
        <SearchMenu console={console} />
        <AccountMenu console={console} />
      </div>
    </header>
  );
}
